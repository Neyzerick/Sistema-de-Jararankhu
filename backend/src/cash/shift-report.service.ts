import { Injectable, NotFoundException } from '@nestjs/common';
import { calculateBalances } from './cash-balances.js';
import { PrismaService } from '../prisma/prisma.service.js';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { STAY_TV_FEE_DESCRIPTION } from '../stays/stay-tv-fee.js';
import { formatStayStartTime } from '../stays/stay-start-time.js';

const isTvFee = (detail: { type: string; description: string }) =>
  detail.type === 'OTRO' && detail.description === STAY_TV_FEE_DESCRIPTION;

function getCollectedDetails<T extends { type: string; description: string; subtotal: unknown }>(
  payment: { amount: unknown; details: T[] },
) {
  const details = payment.details.filter((detail) =>
    detail.type === 'ESTADIA' || detail.type === 'PRODUCTO' || isTvFee(detail),
  );
  const original = details.reduce((sum, detail) => sum + Number(detail.subtotal), 0);
  const collected = Number(payment.amount);
  const tv = details.reduce((sum, detail) => sum + (isTvFee(detail) ? Number(detail.subtotal) : 0), 0);
  // Cuando el cobro cubre la TV y hay otros conceptos, la TV conserva su importe.
  // El resto se reparte en proporción a los subtotales del comprobante histórico.
  const preserveTv = original > tv && collected >= tv;
  return details.map((detail) => ({
    ...detail,
    collectedAmount: preserveTv
      ? isTvFee(detail) ? Number(detail.subtotal) : Number(detail.subtotal) * (collected - tv) / (original - tv)
      : original > 0 ? Number(detail.subtotal) * collected / original : 0,
  }));
}

const getDetailPaymentSplit = (
  payment: { method: string; amount: unknown; amountCash?: unknown; amountQr?: unknown },
  detailAmount: number,
): { cash: number; qr: number } => {
  const method = payment.method;
  if (method === 'EFECTIVO') {
    return { cash: detailAmount, qr: 0 };
  }
  if (method === 'QR' || method === 'TRANSFERENCIA') {
    return { cash: 0, qr: detailAmount };
  }
  if (method === 'MIXTO') {
    const totalAmount = Number(payment.amount) || 0;
    const cashPortion = Number(payment.amountCash) || 0;
    const qrPortion = Number(payment.amountQr) || 0;
    if (totalAmount > 0) {
      const cashRatio = cashPortion / totalAmount;
      const qrRatio = qrPortion / totalAmount;
      return {
        cash: detailAmount * cashRatio,
        qr: detailAmount * qrRatio,
      };
    }
  }
  return { cash: detailAmount, qr: 0 };
};

type ReportFormat = 'xlsx' | 'pdf';

type ProductRow = { name: string; quantity: number; amount: number; kind: 'CORTESIA' | 'ADICIONAL' | 'YAPA' };

function productLabel(product?: ProductRow) {
  if (!product) return '';
  return product.kind === 'YAPA' ? `Yapa · ${product.name}` : product.name;
}

@Injectable()
export class ShiftReportService {
  constructor(private readonly prisma: PrismaService) {}

  async build(shiftId: string) {
    const shift = await this.prisma.cashShift.findUnique({
      where: { id: shiftId },
      include: {
        openedBy: { select: { username: true } },
        closedBy: { select: { username: true } },
        payments: {
          where: { status: 'COMPLETADO' },
          orderBy: { createdAt: 'asc' },
          include: {
            stay: { select: { id: true, peopleCount: true, startTime: true } },
            details: { orderBy: { createdAt: 'asc' } },
          },
        },
      },
    });
    if (!shift) throw new NotFoundException('Turno de caja no encontrado');

    const groups = new Map<string, number>();
    const members = new Set<string>();
    const courtesy = new Map<string, ProductRow>();
    const additional = new Map<string, ProductRow>();
    let stayIncome = 0;
    let stayIncomeCash = 0;
    let stayIncomeQr = 0;
    let productIncome = 0;
    let productIncomeCash = 0;
    let productIncomeQr = 0;
    let tvIncome = 0;
    let tvIncomeCash = 0;
    let tvIncomeQr = 0;
    const stayIds = new Set<string>();

    for (const payment of shift.payments) {
      if (payment.stayId && payment.stay) {
        groups.set(payment.stayId, payment.stay.peopleCount);
        stayIds.add(payment.stayId);
      }
      // Dos personas pueden pagar la misma mesa en comprobantes distintos.
      // Cada comprobante aporta al turno únicamente lo recaudado por sus conceptos.
      for (const detail of getCollectedDetails(payment)) {
        const amount = detail.collectedAmount;
        const { cash: detailCash, qr: detailQr } = getDetailPaymentSplit(payment, amount);

        if (detail.type === 'ESTADIA') {
          stayIncome += amount;
          stayIncomeCash += detailCash;
          stayIncomeQr += detailQr;
          if (detail.stayMemberId) members.add(detail.stayMemberId);
        } else if (detail.type === 'PRODUCTO') {
          productIncome += amount;
          productIncomeCash += detailCash;
          productIncomeQr += detailQr;
          const current = additional.get(detail.description) || {
            name: detail.description,
            quantity: 0,
            amount: 0,
            kind: 'ADICIONAL' as const,
          };
          current.quantity += detail.quantity;
          current.amount += amount;
          additional.set(current.name, current);
        } else if (isTvFee(detail)) {
          tvIncome += amount;
          tvIncomeCash += detailCash;
          tvIncomeQr += detailQr;
        }
      }
    }

    // El reporte muestra los productos de cortesía solicitados por los grupos
    // liquidados en el turno. Se excluyen los cancelados, aunque todavía no
    // hayan sido entregados por cocina.
    if (stayIds.size > 0) {
      const requestedCourtesyItems = await this.prisma.orderItem.findMany({
        where: {
          isComplimentary: true,
          status: { not: 'CANCELADO' },
          order: { stayId: { in: [...stayIds] } },
        },
        include: { menuItem: { select: { name: true } } },
      });
      for (const item of requestedCourtesyItems) {
        const kind = item.yapaMemberId ? 'YAPA' : 'CORTESIA';
        const key = `${kind}:${item.menuItem.name}`;
        const current = courtesy.get(key) || { name: item.menuItem.name, quantity: 0, amount: 0, kind };
        current.quantity += item.quantity + item.upsizeQuantity;
        courtesy.set(key, current);
      }
    }

    // Si el turno contiene cobros individuales, cada miembro se cuenta una sola vez.
    // En cobros grupales sin detalle individual, se usa la cantidad registrada
    // en la estadía, también sin duplicar grupos con abonos parciales.
    const people = members.size || [...groups.values()].reduce((sum, count) => sum + count, 0);
    const products = [...courtesy.values(), ...additional.values()];
    const additionalCount = [...additional.values()].reduce((sum, row) => sum + row.quantity, 0);

    const roundedStayIncome = Number(stayIncome.toFixed(2));
    const roundedStayIncomeCash = Number(stayIncomeCash.toFixed(2));
    const roundedStayIncomeQr = Number((roundedStayIncome - roundedStayIncomeCash).toFixed(2));

    const roundedProductIncome = Number(productIncome.toFixed(2));
    const roundedProductIncomeCash = Number(productIncomeCash.toFixed(2));
    const roundedProductIncomeQr = Number((roundedProductIncome - roundedProductIncomeCash).toFixed(2));

    const roundedTvIncome = Number(tvIncome.toFixed(2));
    const roundedTvIncomeCash = Number(tvIncomeCash.toFixed(2));
    const roundedTvIncomeQr = Number((roundedTvIncome - roundedTvIncomeCash).toFixed(2));

    const { totalCashSales: totalCash, totalQrSales: totalQr, totalSales: totalIncome } =
      calculateBalances(0, shift.payments, []);

    return {
      shift: {
        id: shift.id,
        type: shift.shiftType,
        status: shift.status,
        openedAt: shift.openedAt,
        closedAt: shift.closedAt,
        openedBy: shift.openedBy.username,
        closedBy: shift.closedBy?.username || null,
      },
      summary: {
        people,
        groups: groups.size,
        additionalCount,
        stayIncome: roundedStayIncome,
        stayIncomeCash: roundedStayIncomeCash,
        stayIncomeQr: roundedStayIncomeQr,
        productIncome: roundedProductIncome,
        productIncomeCash: roundedProductIncomeCash,
        productIncomeQr: roundedProductIncomeQr,
        tvIncome: roundedTvIncome,
        tvIncomeCash: roundedTvIncomeCash,
        tvIncomeQr: roundedTvIncomeQr,
        totalCash,
        totalQr,
        totalIncome,
      },
      products,
      payments: shift.payments.map((payment) => ({
        number: payment.paymentNumber || 0,
        date: payment.createdAt,
        group: payment.stay ? formatStayStartTime(payment.stay.startTime) : 'Sin grupo',
        method: payment.method,
        amount: Number(payment.amount),
        stayIncome: Number(getCollectedDetails(payment).filter((d) => d.type === 'ESTADIA').reduce((sum, d) => sum + d.collectedAmount, 0).toFixed(2)),
        productIncome: Number(getCollectedDetails(payment).filter((d) => d.type === 'PRODUCTO').reduce((sum, d) => sum + d.collectedAmount, 0).toFixed(2)),
        tvIncome: Number(getCollectedDetails(payment).filter(isTvFee).reduce((sum, d) => sum + d.collectedAmount, 0).toFixed(2)),
      })),
    };
  }

  async export(shiftId: string, format: ReportFormat): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const report = await this.build(shiftId);
    const suffix = `${report.shift.openedAt.toISOString().slice(0, 10)}-${report.shift.type.toLowerCase()}`;
    if (format === 'xlsx') return this.exportExcel(report, suffix);
    return this.generarPdf(report, suffix);
  }

  async calcularEstadisticas(period: 'day' | 'week' | 'month' = 'day', from?: string, to?: string) {
    const inicioPredeterminado = new Date();
    if (period === 'day') {
      // La vista diaria representa la semana actual: lunes a domingo.
      const diasDesdeElLunes = (inicioPredeterminado.getDay() + 6) % 7;
      inicioPredeterminado.setDate(inicioPredeterminado.getDate() - diasDesdeElLunes);
      inicioPredeterminado.setHours(0, 0, 0, 0);
    } else if (period === 'week') {
      // La vista semanal contiene únicamente las semanas del mes actual.
      inicioPredeterminado.setDate(1);
      inicioPredeterminado.setHours(0, 0, 0, 0);
    } else {
      // La vista mensual compara enero a diciembre del año en curso.
      inicioPredeterminado.setMonth(0, 1);
      inicioPredeterminado.setHours(0, 0, 0, 0);
    }
    const interpretarFechaDelRango = (value: string | undefined, endOfDay = false) => {
      if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
      const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}-04:00`);
      return Number.isNaN(date.getTime()) ? null : date;
    };
    const fechaInicialSolicitada = interpretarFechaDelRango(from);
    const fechaFinalSolicitada = interpretarFechaDelRango(to, true);
    const desde = fechaInicialSolicitada || inicioPredeterminado;
    const hasta = fechaFinalSolicitada || new Date();
    if (desde > hasta) return { period, trends: [], topCourtesy: [], topAdditional: [], peakHours: [] };
    const shifts = await this.prisma.cashShift.findMany({
      where: { openedAt: { gte: desde, lte: hasta } },
      orderBy: { openedAt: 'asc' },
      include: {
        payments: {
          where: { status: 'COMPLETADO' },
          include: {
            stay: { select: { id: true, peopleCount: true, startTime: true } },
            details: true,
          },
        },
      },
    });
    const agruparPorPeriodo = (date: Date) => {
      const d = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
      if (period === 'day') return { key: d, label: new Intl.DateTimeFormat('es-BO', { weekday: 'short', day: '2-digit', timeZone: 'America/La_Paz' }).format(date) };
      if (period === 'month') return { key: d.slice(0, 7), label: new Intl.DateTimeFormat('es-BO', { month: 'short', year: 'numeric', timeZone: 'America/La_Paz' }).format(date) };
      const copy = new Date(`${d}T12:00:00`);
      const weekday = copy.getDay() || 7;
      copy.setDate(copy.getDate() - weekday + 1);
      const end = new Date(copy);
      end.setDate(end.getDate() + 6);
      const shortDate = new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: 'short', timeZone: 'America/La_Paz' });
      return { key: `week-${new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).format(copy)}`, label: `${shortDate.format(copy)} – ${shortDate.format(end)}` };
    };
    const ingresosPorPeriodo = new Map<string, { label: string; people: number; stayIncome: number; productIncome: number; tvIncome: number; total: number }>();
    // Mantiene el eje X continuo: si un día/semana/mes no tuvo ventas, se ve
    // como una barra en cero en vez de desaparecer de la gráfica.
    const maximoDePeriodos = period === 'day' ? 62 : period === 'week' ? 60 : 24;
    const cursor = new Date(desde);
    let periodosContados = 0;
    while (cursor <= hasta && periodosContados < maximoDePeriodos) {
      const periodoAgrupado = agruparPorPeriodo(cursor);
      if (!ingresosPorPeriodo.has(periodoAgrupado.key)) ingresosPorPeriodo.set(periodoAgrupado.key, { label: periodoAgrupado.label, people: 0, stayIncome: 0, productIncome: 0, tvIncome: 0, total: 0 });
      if (period === 'day') cursor.setDate(cursor.getDate() + 1);
      else if (period === 'week') cursor.setDate(cursor.getDate() + 7);
      else cursor.setMonth(cursor.getMonth() + 1);
      periodosContados += 1;
    }
    const additional = new Map<string, number>();
    const stayIds = new Set<string>();
    const stayHours = new Map<string, { hour: string; people: number }>();

    for (const shift of shifts) {
      const periodoAgrupado = agruparPorPeriodo(shift.openedAt);
      const resumenDelPeriodo = ingresosPorPeriodo.get(periodoAgrupado.key) || { label: periodoAgrupado.label, people: 0, stayIncome: 0, productIncome: 0, tvIncome: 0, total: 0 };
      for (const payment of shift.payments) {
        if (payment.stay) {
          if (!stayHours.has(payment.stay.id)) {
            const hour = new Intl.DateTimeFormat('es-BO', { hour: '2-digit', hourCycle: 'h23', timeZone: 'America/La_Paz' }).format(payment.stay.startTime);
            stayHours.set(payment.stay.id, { hour: `${hour}:00`, people: payment.stay.peopleCount });
            resumenDelPeriodo.people += payment.stay.peopleCount;
          }
          stayIds.add(payment.stay.id);
        }
        resumenDelPeriodo.total += Number(payment.amount);
        for (const detail of getCollectedDetails(payment)) {
          if (detail.type === 'ESTADIA') resumenDelPeriodo.stayIncome += detail.collectedAmount;
          if (detail.type === 'PRODUCTO') {
            resumenDelPeriodo.productIncome += detail.collectedAmount;
            additional.set(detail.description, (additional.get(detail.description) || 0) + detail.quantity);
          }
          if (isTvFee(detail)) resumenDelPeriodo.tvIncome += detail.collectedAmount;
        }
      }
      resumenDelPeriodo.total = Number(resumenDelPeriodo.total.toFixed(2));
      ingresosPorPeriodo.set(periodoAgrupado.key, resumenDelPeriodo);
    }
    const courtesy = new Map<string, number>();
    if (stayIds.size) {
      const items = await this.prisma.orderItem.findMany({ where: { isComplimentary: true, yapaMemberId: null, status: { not: 'CANCELADO' }, order: { stayId: { in: [...stayIds] } } }, include: { menuItem: { select: { name: true } } } });
      for (const item of items) courtesy.set(item.menuItem.name, (courtesy.get(item.menuItem.name) || 0) + item.quantity + item.upsizeQuantity);
    }
    const rank = (items: Map<string, number>) => [...items.entries()].map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity).slice(0, 5);
    const hours = [...stayHours.values()].reduce((acc, row) => { acc.set(row.hour, (acc.get(row.hour) || 0) + row.people); return acc; }, new Map<string, number>());
    return {
      period,
      trends: [...ingresosPorPeriodo.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => row),
      topCourtesy: rank(courtesy),
      topAdditional: rank(additional),
      peakHours: [...hours.entries()].map(([hour, people]) => ({ hour, people })).sort((a, b) => a.hour.localeCompare(b.hour)),
    };
  }

  private async exportExcel(report: Awaited<ReturnType<ShiftReportService['build']>>, suffix: string) {
    const book = new ExcelJS.Workbook();
    book.creator = 'Jararankhu Anticafe';
    const sheet = book.addWorksheet('Resumen de turno');
    sheet.columns = [{ width: 28 }, { width: 18 }, { width: 18 }, { width: 18 }];
    sheet.mergeCells('A1:D1');
    sheet.getCell('A1').value = 'REPORTE DE VENTAS POR TURNO - JARARANKHU';
    sheet.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    sheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF172554' } };
    sheet.getCell('A3').value = 'Turno'; sheet.getCell('B3').value = report.shift.type;
    sheet.getCell('A4').value = 'Apertura'; sheet.getCell('B4').value = report.shift.openedAt;
    sheet.getCell('B4').numFmt = 'dd/mm/yyyy hh:mm';
    sheet.getCell('A5').value = 'Responsable'; sheet.getCell('B5').value = report.shift.openedBy;
    sheet.addRow([]);

    sheet.addRow(['INDICADOR', 'CANTIDAD', '', '']);
    const headerIndicadores = sheet.lastRow!;
    headerIndicadores.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerIndicadores.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    sheet.addRow(['Personas atendidas', report.summary.people]);
    sheet.addRow(['Grupos atendidos', report.summary.groups]);
    sheet.addRow(['Adicionales vendidos', report.summary.additionalCount]);

    sheet.addRow([]);
    sheet.addRow(['DESGLOSE DE INGRESOS', 'EFECTIVO', 'QR', 'TOTAL']);
    const headerDesglose = sheet.lastRow!;
    headerDesglose.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerDesglose.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF172554' } };
    headerDesglose.alignment = { horizontal: 'center' };
    sheet.getCell(`A${sheet.rowCount}`).alignment = { horizontal: 'left' };

    const stayRow = sheet.addRow(['Tiempo de estadía', report.summary.stayIncomeCash, report.summary.stayIncomeQr, report.summary.stayIncome]);
    const prodRow = sheet.addRow(['Venta de productos', report.summary.productIncomeCash, report.summary.productIncomeQr, report.summary.productIncome]);
    const tvRow = sheet.addRow(['Ingresos por TV', report.summary.tvIncomeCash, report.summary.tvIncomeQr, report.summary.tvIncome]);
    const totalRow = sheet.addRow(['TOTAL VENDIDO', report.summary.totalCash, report.summary.totalQr, report.summary.totalIncome]);
    totalRow.font = { bold: true };
    totalRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };

    [stayRow, prodRow, tvRow, totalRow].forEach((row) => {
      row.getCell(2).numFmt = '"Bs "#,##0.00';
      row.getCell(3).numFmt = '"Bs "#,##0.00';
      row.getCell(4).numFmt = '"Bs "#,##0.00';
    });

    const courtesyProducts = report.products.filter((product) => product.kind !== 'ADICIONAL');
    const additionalProducts = report.products.filter((product) => product.kind === 'ADICIONAL');
    sheet.addRow([]);
    sheet.mergeCells(`A${sheet.rowCount + 1}:D${sheet.rowCount + 1}`);
    sheet.addRow(['DETALLE DE PRODUCTOS']);
    sheet.lastRow!.font = { bold: true };
    sheet.lastRow!.alignment = { horizontal: 'center' };
    sheet.mergeCells(`A${sheet.rowCount + 1}:B${sheet.rowCount + 1}`);
    sheet.mergeCells(`C${sheet.rowCount + 1}:D${sheet.rowCount + 1}`);
    sheet.addRow(['CORTESÍA / YAPA', '', 'ADICIONAL', '']);
    sheet.lastRow!.font = { bold: true };
    sheet.lastRow!.alignment = { horizontal: 'center' };
    sheet.getCell(`A${sheet.rowCount}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCDEBF4' } };
    sheet.getCell(`C${sheet.rowCount}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9EAD3' } };
    sheet.addRow(['PRODUCTO', 'CANTIDAD', 'PRODUCTO', 'CANTIDAD']).font = { bold: true };
    for (let index = 0; index < Math.max(courtesyProducts.length, additionalProducts.length); index += 1) {
      const courtesyProduct = courtesyProducts[index];
      const additionalProduct = additionalProducts[index];
      sheet.addRow([productLabel(courtesyProduct), courtesyProduct?.quantity || '', additionalProduct?.name || '', additionalProduct?.quantity || '']);
    }
    const buffer = Buffer.from(await book.xlsx.writeBuffer());
    return { buffer, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename: `reporte-turno-${suffix}.xlsx` };
  }

  private generarPdf(reporte: Awaited<ReturnType<ShiftReportService['build']>>, sufijo: string): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    return new Promise((resolve) => {
      const documento = new PDFDocument({ margin: 45, size: 'A4' });
      const fragmentos: Buffer[] = [];
      documento.on('data', (chunk) => fragmentos.push(chunk));
      documento.on('end', () => resolve({ buffer: Buffer.concat(fragmentos), contentType: 'application/pdf', filename: `reporte-turno-${sufijo}.pdf` }));
      documento.fontSize(16).fillColor('#172554').text('REPORTE DE VENTAS POR TURNO');
      documento.fontSize(10).fillColor('#334155').text(`Turno: ${reporte.shift.type} | Apertura: ${reporte.shift.openedAt.toLocaleString('es-BO')} | Responsable: ${reporte.shift.openedBy}`);
      documento.moveDown(0.7);

      // Tarjetas de indicadores operativos
      let y = documento.y;
      const indicadores = [
        { label: 'Personas atendidas', value: String(reporte.summary.people), x: 45, w: 160 },
        { label: 'Grupos atendidos', value: String(reporte.summary.groups), x: 215, w: 160 },
        { label: 'Adicionales vendidos', value: String(reporte.summary.additionalCount), x: 385, w: 165 },
      ];
      for (const m of indicadores) {
        documento.roundedRect(m.x, y, m.w, 36, 4).fillAndStroke('#f8fafc', '#e2e8f0');
        documento.font('Helvetica').fontSize(8).fillColor('#64748b').text(m.label, m.x + 8, y + 6, { width: m.w - 16 });
        documento.font('Helvetica-Bold').fontSize(12).fillColor('#0f172a').text(m.value, m.x + 8, y + 18, { width: m.w - 16 });
      }

      y += 48;
      // Tabla de Desglose de Ingresos (Efectivo vs QR)
      documento.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a').text('Desglose de ingresos (Efectivo y QR)', 45, y);
      y += 18;

      // Encabezados de tabla de desglose
      documento.rect(45, y, 505, 22).fillAndStroke('#1e293b', '#0f172a');
      documento.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff').text('CONCEPTO', 56, y + 7, { width: 170 });
      documento.text('EFECTIVO', 230, y + 7, { width: 95, align: 'right' });
      documento.text('QR', 335, y + 7, { width: 95, align: 'right' });
      documento.text('TOTAL', 440, y + 7, { width: 100, align: 'right' });
      y += 22;

      const filasDeIngresos = [
        { label: 'Tiempo de estadía', cash: reporte.summary.stayIncomeCash, qr: reporte.summary.stayIncomeQr, total: reporte.summary.stayIncome, isTotal: false },
        { label: 'Venta de productos', cash: reporte.summary.productIncomeCash, qr: reporte.summary.productIncomeQr, total: reporte.summary.productIncome, isTotal: false },
        { label: 'Ingresos por TV', cash: reporte.summary.tvIncomeCash, qr: reporte.summary.tvIncomeQr, total: reporte.summary.tvIncome, isTotal: false },
        { label: 'TOTAL VENDIDO', cash: reporte.summary.totalCash, qr: reporte.summary.totalQr, total: reporte.summary.totalIncome, isTotal: true },
      ];

      for (const row of filasDeIngresos) {
        const isTotal = row.isTotal;
        documento.rect(45, y, 505, 22).fillAndStroke(isTotal ? '#dcfce7' : '#ffffff', isTotal ? '#86efac' : '#e2e8f0');
        documento.moveTo(230, y).lineTo(230, y + 22).stroke(isTotal ? '#86efac' : '#e2e8f0');
        documento.moveTo(335, y).lineTo(335, y + 22).stroke(isTotal ? '#86efac' : '#e2e8f0');
        documento.moveTo(440, y).lineTo(440, y + 22).stroke(isTotal ? '#86efac' : '#e2e8f0');

        documento.font('Helvetica-Bold').fontSize(8.5).fillColor(isTotal ? '#14532d' : '#0f172a').text(row.label, 56, y + 7, { width: 170 });
        documento.font(isTotal ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor(isTotal ? '#166534' : '#334155').text(`Bs ${row.cash.toFixed(2)}`, 230, y + 7, { width: 95, align: 'right' });
        documento.font(isTotal ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor(isTotal ? '#166534' : '#334155').text(`Bs ${row.qr.toFixed(2)}`, 335, y + 7, { width: 95, align: 'right' });
        documento.font('Helvetica-Bold').fontSize(8.5).fillColor(isTotal ? '#14532d' : '#0f172a').text(`Bs ${row.total.toFixed(2)}`, 440, y + 7, { width: 100, align: 'right' });
        y += 22;
      }

      const courtesyProducts = reporte.products.filter((product) => product.kind !== 'ADICIONAL');
      const additionalProducts = reporte.products.filter((product) => product.kind === 'ADICIONAL');
      let detailY = y + 16;
      documento.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a').text('Detalle de productos', 45, detailY);
      detailY += 20;
      const dibujarEncabezadosDeProductos = (headerY: number) => {
        // PDFKit actualiza doc.y después de cada text(); coordenadas fijas
        // mantienen los cuatro títulos en la columna correcta.
        documento.rect(45, headerY, 250, 22).fillAndStroke('#bfe3f0', '#8fc5d8');
        documento.rect(295, headerY, 255, 22).fillAndStroke('#cfe5b8', '#a9cb8e');
        documento.font('Helvetica-Bold').fontSize(8).fillColor('#17324d').text('CORTESÍA / YAPA', 45, headerY + 7, { width: 250, align: 'center' });
        documento.text('ADICIONAL', 295, headerY + 7, { width: 255, align: 'center' });
        const columnY = headerY + 22;
        documento.rect(45, columnY, 170, 20).fillAndStroke('#eaf2f6', '#cbd5e1');
        documento.rect(215, columnY, 80, 20).fillAndStroke('#eaf2f6', '#cbd5e1');
        documento.rect(295, columnY, 170, 20).fillAndStroke('#edf5e8', '#cbd5e1');
        documento.rect(465, columnY, 85, 20).fillAndStroke('#edf5e8', '#cbd5e1');
        documento.font('Helvetica-Bold').fontSize(7.5).fillColor('#334155').text('PRODUCTO', 56, columnY + 6, { width: 150 });
        documento.text('CANTIDAD', 220, columnY + 6, { width: 65, align: 'right' });
        documento.text('PRODUCTO', 306, columnY + 6, { width: 150 });
        documento.text('CANTIDAD', 470, columnY + 6, { width: 65, align: 'right' });
        return columnY + 20;
      };
      detailY = dibujarEncabezadosDeProductos(detailY);
      if (courtesyProducts.length + additionalProducts.length === 0) {
        documento.font('Helvetica').fontSize(9).fillColor('#64748b').text('No se registraron productos asociados a los cobros de este turno.', 56, detailY + 8);
        detailY += 24;
      }
      for (let index = 0; index < Math.max(courtesyProducts.length, additionalProducts.length); index += 1) {
        if (detailY > 740) {
          documento.addPage();
          detailY = dibujarEncabezadosDeProductos(50);
        }
        const rowY = detailY;
        documento.rect(45, rowY, 505, 22).fillAndStroke('#ffffff', '#e2e8f0');
        documento.moveTo(215, rowY).lineTo(215, rowY + 22).stroke('#e2e8f0');
        documento.moveTo(295, rowY).lineTo(295, rowY + 22).stroke('#e2e8f0');
        documento.moveTo(465, rowY).lineTo(465, rowY + 22).stroke('#e2e8f0');
        const courtesyProduct = courtesyProducts[index];
        const additionalProduct = additionalProducts[index];
        documento.font('Helvetica').fontSize(8).fillColor('#0f172a').text(productLabel(courtesyProduct), 56, rowY + 7, { width: 150, ellipsis: true });
        documento.font('Helvetica-Bold').text(courtesyProduct ? String(courtesyProduct.quantity) : '', 220, rowY + 7, { width: 65, align: 'right' });
        documento.font('Helvetica').text(additionalProduct?.name || '', 306, rowY + 7, { width: 150, ellipsis: true });
        documento.text(additionalProduct ? String(additionalProduct.quantity) : '', 470, rowY + 7, { width: 65, align: 'right' });
        detailY = rowY + 22;
      }
      documento.font('Helvetica').fontSize(8).fillColor('#64748b').text('Los ingresos de estadía y productos se calculan desde los detalles de pago registrados en este turno, divididos entre efectivo y QR.', 45, detailY + 14, { width: 505 });
      documento.end();
    });
  }
}
