import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

type ReportFormat = 'xlsx' | 'pdf';

type ProductRow = { name: string; quantity: number; amount: number; kind: 'CORTESIA' | 'ADICIONAL' };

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
            stay: { select: { id: true, clientName: true, peopleCount: true } },
            details: { orderBy: { createdAt: 'asc' } },
            orderItems: { include: { menuItem: { select: { name: true, price: true } } } },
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
    let productIncome = 0;
    const stayIds = new Set<string>();

    for (const payment of shift.payments) {
      if (payment.stayId && payment.stay) {
        groups.set(payment.stayId, payment.stay.peopleCount);
        stayIds.add(payment.stayId);
      }
      for (const detail of payment.details) {
        const amount = Number(detail.subtotal);
        if (detail.type === 'ESTADIA') {
          stayIncome += amount;
          if (detail.stayMemberId) members.add(detail.stayMemberId);
        } else if (detail.type === 'PRODUCTO') {
          productIncome += amount;
        }
      }
      for (const item of payment.orderItems.filter((entry) => !entry.isComplimentary)) {
        const collection = additional;
        const current = collection.get(item.menuItem.name) || {
          name: item.menuItem.name,
          quantity: 0,
          amount: 0,
          kind: 'ADICIONAL',
        };
        current.quantity += item.quantity + item.upsizeQuantity;
        current.amount += Number(item.menuItem.price || 0) * item.quantity + Number(item.upsizeUnitPrice || 0) * item.upsizeQuantity;
        collection.set(current.name, current);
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
        const current = courtesy.get(item.menuItem.name) || { name: item.menuItem.name, quantity: 0, amount: 0, kind: 'CORTESIA' as const };
        current.quantity += item.quantity + item.upsizeQuantity;
        courtesy.set(current.name, current);
      }
    }

    // Si el turno contiene cobros individuales, cada miembro se cuenta una sola vez.
    // En cobros grupales sin detalle individual, se usa la cantidad registrada
    // en la estadía, también sin duplicar grupos con abonos parciales.
    const people = members.size || [...groups.values()].reduce((sum, count) => sum + count, 0);
    const products = [...courtesy.values(), ...additional.values()];
    const additionalCount = [...additional.values()].reduce((sum, row) => sum + row.quantity, 0);
    const totalIncome = Number((stayIncome + productIncome).toFixed(2));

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
        stayIncome: Number(stayIncome.toFixed(2)),
        productIncome: Number(productIncome.toFixed(2)),
        totalIncome,
      },
      products,
      payments: shift.payments.map((payment) => ({
        number: payment.paymentNumber || 0,
        date: payment.createdAt,
        group: payment.stay?.clientName || 'Sin grupo',
        method: payment.method,
        amount: Number(payment.amount),
        stayIncome: Number(payment.details.filter((d) => d.type === 'ESTADIA').reduce((sum, d) => sum + Number(d.subtotal), 0).toFixed(2)),
        productIncome: Number(payment.details.filter((d) => d.type === 'PRODUCTO').reduce((sum, d) => sum + Number(d.subtotal), 0).toFixed(2)),
      })),
    };
  }

  async export(shiftId: string, format: ReportFormat): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const report = await this.build(shiftId);
    const suffix = `${report.shift.openedAt.toISOString().slice(0, 10)}-${report.shift.type.toLowerCase()}`;
    if (format === 'xlsx') return this.exportExcel(report, suffix);
    return this.exportPdf(report, suffix);
  }

  async analytics(period: 'day' | 'week' | 'month' = 'day', from?: string, to?: string) {
    const defaultSince = new Date();
    if (period === 'day') {
      // La vista diaria representa la semana actual: lunes a domingo.
      const mondayOffset = (defaultSince.getDay() + 6) % 7;
      defaultSince.setDate(defaultSince.getDate() - mondayOffset);
      defaultSince.setHours(0, 0, 0, 0);
    } else if (period === 'week') {
      // La vista semanal contiene únicamente las semanas del mes actual.
      defaultSince.setDate(1);
      defaultSince.setHours(0, 0, 0, 0);
    } else {
      // La vista mensual compara enero a diciembre del año en curso.
      defaultSince.setMonth(0, 1);
      defaultSince.setHours(0, 0, 0, 0);
    }
    const parseRangeDate = (value: string | undefined, endOfDay = false) => {
      if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
      const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}-04:00`);
      return Number.isNaN(date.getTime()) ? null : date;
    };
    const requestedFrom = parseRangeDate(from);
    const requestedTo = parseRangeDate(to, true);
    const since = requestedFrom || defaultSince;
    const until = requestedTo || new Date();
    if (since > until) return { period, trends: [], topCourtesy: [], topAdditional: [], peakHours: [] };
    const shifts = await this.prisma.cashShift.findMany({
      where: { openedAt: { gte: since, lte: until } },
      orderBy: { openedAt: 'asc' },
      include: {
        payments: {
          where: { status: 'COMPLETADO' },
          include: {
            stay: { select: { id: true, peopleCount: true, startTime: true } },
            details: true,
            orderItems: { where: { isComplimentary: false }, include: { menuItem: { select: { name: true, price: true } } } },
          },
        },
      },
    });
    const bucket = (date: Date) => {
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
    const trends = new Map<string, { label: string; people: number; stayIncome: number; productIncome: number; total: number }>();
    // Mantiene el eje X continuo: si un día/semana/mes no tuvo ventas, se ve
    // como una barra en cero en vez de desaparecer de la gráfica.
    const maxBuckets = period === 'day' ? 62 : period === 'week' ? 60 : 24;
    const cursor = new Date(since);
    let bucketCount = 0;
    while (cursor <= until && bucketCount < maxBuckets) {
      const grouping = bucket(cursor);
      if (!trends.has(grouping.key)) trends.set(grouping.key, { label: grouping.label, people: 0, stayIncome: 0, productIncome: 0, total: 0 });
      if (period === 'day') cursor.setDate(cursor.getDate() + 1);
      else if (period === 'week') cursor.setDate(cursor.getDate() + 7);
      else cursor.setMonth(cursor.getMonth() + 1);
      bucketCount += 1;
    }
    const additional = new Map<string, number>();
    const stayIds = new Set<string>();
    const stayHours = new Map<string, { hour: string; people: number }>();

    for (const shift of shifts) {
      const grouping = bucket(shift.openedAt);
      const row = trends.get(grouping.key) || { label: grouping.label, people: 0, stayIncome: 0, productIncome: 0, total: 0 };
      for (const payment of shift.payments) {
        if (payment.stay) {
          if (!stayHours.has(payment.stay.id)) {
            const hour = new Intl.DateTimeFormat('es-BO', { hour: '2-digit', hourCycle: 'h23', timeZone: 'America/La_Paz' }).format(payment.stay.startTime);
            stayHours.set(payment.stay.id, { hour: `${hour}:00`, people: payment.stay.peopleCount });
            row.people += payment.stay.peopleCount;
          }
          stayIds.add(payment.stay.id);
        }
        for (const detail of payment.details) {
          if (detail.type === 'ESTADIA') row.stayIncome += Number(detail.subtotal);
          if (detail.type === 'PRODUCTO') row.productIncome += Number(detail.subtotal);
        }
        for (const item of payment.orderItems) additional.set(item.menuItem.name, (additional.get(item.menuItem.name) || 0) + item.quantity + item.upsizeQuantity);
      }
      row.total = Number((row.stayIncome + row.productIncome).toFixed(2));
      trends.set(grouping.key, row);
    }
    const courtesy = new Map<string, number>();
    if (stayIds.size) {
      const items = await this.prisma.orderItem.findMany({ where: { isComplimentary: true, status: { not: 'CANCELADO' }, order: { stayId: { in: [...stayIds] } } }, include: { menuItem: { select: { name: true } } } });
      for (const item of items) courtesy.set(item.menuItem.name, (courtesy.get(item.menuItem.name) || 0) + item.quantity + item.upsizeQuantity);
    }
    const rank = (items: Map<string, number>) => [...items.entries()].map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity).slice(0, 5);
    const hours = [...stayHours.values()].reduce((acc, row) => { acc.set(row.hour, (acc.get(row.hour) || 0) + row.people); return acc; }, new Map<string, number>());
    return {
      period,
      trends: [...trends.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => row),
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
    sheet.addRow(['INDICADOR', 'CANTIDAD', 'INGRESO ESTADIA', 'INGRESO PRODUCTOS']);
    const header = sheet.lastRow!;
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    sheet.addRow(['Personas atendidas', report.summary.people]);
    sheet.addRow(['Grupos atendidos', report.summary.groups]);
    sheet.addRow(['Adicionales vendidos', report.summary.additionalCount]);
    sheet.addRow(['Ingresos', '', report.summary.stayIncome, report.summary.productIncome]);
    sheet.addRow(['TOTAL VENDIDO', '', '', report.summary.totalIncome]).font = { bold: true };
    sheet.getCell(`D${sheet.rowCount}`).numFmt = '"Bs "#,##0.00';
    const courtesyProducts = report.products.filter((product) => product.kind === 'CORTESIA');
    const additionalProducts = report.products.filter((product) => product.kind === 'ADICIONAL');
    sheet.addRow([]);
    sheet.mergeCells(`A${sheet.rowCount + 1}:D${sheet.rowCount + 1}`);
    sheet.addRow(['DETALLE DE PRODUCTOS']);
    sheet.lastRow!.font = { bold: true };
    sheet.lastRow!.alignment = { horizontal: 'center' };
    sheet.mergeCells(`A${sheet.rowCount + 1}:B${sheet.rowCount + 1}`);
    sheet.mergeCells(`C${sheet.rowCount + 1}:D${sheet.rowCount + 1}`);
    sheet.addRow(['CORTESÍA', '', 'ADICIONAL', '']);
    sheet.lastRow!.font = { bold: true };
    sheet.lastRow!.alignment = { horizontal: 'center' };
    sheet.getCell(`A${sheet.rowCount}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCDEBF4' } };
    sheet.getCell(`C${sheet.rowCount}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9EAD3' } };
    sheet.addRow(['PRODUCTO', 'CANTIDAD', 'PRODUCTO', 'CANTIDAD']).font = { bold: true };
    for (let index = 0; index < Math.max(courtesyProducts.length, additionalProducts.length); index += 1) {
      const courtesyProduct = courtesyProducts[index];
      const additionalProduct = additionalProducts[index];
      sheet.addRow([courtesyProduct?.name || '', courtesyProduct?.quantity || '', additionalProduct?.name || '', additionalProduct?.quantity || '']);
    }
    const buffer = Buffer.from(await book.xlsx.writeBuffer());
    return { buffer, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename: `reporte-turno-${suffix}.xlsx` };
  }

  private exportPdf(report: Awaited<ReturnType<ShiftReportService['build']>>, suffix: string): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    return new Promise((resolve) => {
      const doc = new PDFDocument({ margin: 45, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: 'application/pdf', filename: `reporte-turno-${suffix}.pdf` }));
      doc.fontSize(16).fillColor('#172554').text('REPORTE DE VENTAS POR TURNO');
      doc.fontSize(10).fillColor('#334155').text(`Turno: ${report.shift.type} | Apertura: ${report.shift.openedAt.toLocaleString('es-BO')} | Responsable: ${report.shift.openedBy}`);
      doc.moveDown();
      const lines = [
        ['Personas atendidas', String(report.summary.people)], ['Grupos atendidos', String(report.summary.groups)],
        ['Adicionales vendidos', String(report.summary.additionalCount)],
        ['Ingresos por estadia', `Bs ${report.summary.stayIncome.toFixed(2)}`], ['Ingresos por productos', `Bs ${report.summary.productIncome.toFixed(2)}`],
        ['TOTAL VENDIDO', `Bs ${report.summary.totalIncome.toFixed(2)}`],
      ];
      let y = doc.y;
      for (const [label, value] of lines) {
        const isTotal = label === 'TOTAL VENDIDO';
        doc.roundedRect(45, y, 505, 25, 3).fillAndStroke(isTotal ? '#dcfce7' : '#f1f5f9', isTotal ? '#86efac' : '#e2e8f0');
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text(label, 56, y + 8, { width: 280 });
        doc.font('Helvetica-Bold').fillColor(isTotal ? '#166534' : '#334155').text(value, 360, y + 8, { width: 175, align: 'right' });
        y += 30;
      }
      const courtesyProducts = report.products.filter((product) => product.kind === 'CORTESIA');
      const additionalProducts = report.products.filter((product) => product.kind === 'ADICIONAL');
      let detailY = y + 4;
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a').text('Detalle de productos', 45, detailY);
      detailY += 20;
      const drawProductHeaders = (headerY: number) => {
        // PDFKit actualiza doc.y después de cada text(); coordenadas fijas
        // mantienen los cuatro títulos en la columna correcta.
        doc.rect(45, headerY, 250, 22).fillAndStroke('#bfe3f0', '#8fc5d8');
        doc.rect(295, headerY, 255, 22).fillAndStroke('#cfe5b8', '#a9cb8e');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#17324d').text('CORTESÍA', 45, headerY + 7, { width: 250, align: 'center' });
        doc.text('ADICIONAL', 295, headerY + 7, { width: 255, align: 'center' });
        const columnY = headerY + 22;
        doc.rect(45, columnY, 170, 20).fillAndStroke('#eaf2f6', '#cbd5e1');
        doc.rect(215, columnY, 80, 20).fillAndStroke('#eaf2f6', '#cbd5e1');
        doc.rect(295, columnY, 170, 20).fillAndStroke('#edf5e8', '#cbd5e1');
        doc.rect(465, columnY, 85, 20).fillAndStroke('#edf5e8', '#cbd5e1');
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#334155').text('PRODUCTO', 56, columnY + 6, { width: 150 });
        doc.text('CANTIDAD', 220, columnY + 6, { width: 65, align: 'right' });
        doc.text('PRODUCTO', 306, columnY + 6, { width: 150 });
        doc.text('CANTIDAD', 470, columnY + 6, { width: 65, align: 'right' });
        return columnY + 20;
      };
      detailY = drawProductHeaders(detailY);
      if (courtesyProducts.length + additionalProducts.length === 0) {
        doc.font('Helvetica').fontSize(9).fillColor('#64748b').text('No se registraron productos asociados a los cobros de este turno.', 56, detailY + 8);
        detailY += 24;
      }
      for (let index = 0; index < Math.max(courtesyProducts.length, additionalProducts.length); index += 1) {
        if (detailY > 740) {
          doc.addPage();
          detailY = drawProductHeaders(50);
        }
        const rowY = detailY;
        doc.rect(45, rowY, 505, 22).fillAndStroke('#ffffff', '#e2e8f0');
        doc.moveTo(215, rowY).lineTo(215, rowY + 22).stroke('#e2e8f0');
        doc.moveTo(295, rowY).lineTo(295, rowY + 22).stroke('#e2e8f0');
        doc.moveTo(465, rowY).lineTo(465, rowY + 22).stroke('#e2e8f0');
        const courtesyProduct = courtesyProducts[index];
        const additionalProduct = additionalProducts[index];
        doc.font('Helvetica').fontSize(8).fillColor('#0f172a').text(courtesyProduct?.name || '', 56, rowY + 7, { width: 150, ellipsis: true });
        doc.font('Helvetica-Bold').text(courtesyProduct ? String(courtesyProduct.quantity) : '', 220, rowY + 7, { width: 65, align: 'right' });
        doc.font('Helvetica').text(additionalProduct?.name || '', 306, rowY + 7, { width: 150, ellipsis: true });
        doc.text(additionalProduct ? String(additionalProduct.quantity) : '', 470, rowY + 7, { width: 65, align: 'right' });
        detailY = rowY + 22;
      }
      doc.font('Helvetica').fontSize(8).fillColor('#64748b').text('Los ingresos de estadía y productos se calculan desde los detalles de pago registrados en este turno.', 45, detailY + 14, { width: 505 });
      doc.end();
    });
  }
}
