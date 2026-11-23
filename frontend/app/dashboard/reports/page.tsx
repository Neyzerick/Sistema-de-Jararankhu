'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BarChart3, Download, FileSpreadsheet, FileText, Printer, Receipt, Users, Wallet, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';

type Shift = {
  id: string;
  shiftType: 'MANANA' | 'TARDE';
  status: 'ABIERTO' | 'CERRADO';
  openedAt: string;
  closedAt: string | null;
  totalSales: number | null;
  openedBy?: { username: string } | null;
};

type Report = {
  shift: { id: string; type: string; status: string; openedAt: string; closedAt: string | null; openedBy: string; closedBy: string | null };
  summary: {
    people: number;
    groups: number;
    additionalCount: number;
    stayIncome: number;
    stayIncomeCash?: number;
    stayIncomeQr?: number;
    productIncome: number;
    productIncomeCash?: number;
    productIncomeQr?: number;
    tvIncome: number;
    tvIncomeCash?: number;
    tvIncomeQr?: number;
    totalCash?: number;
    totalQr?: number;
    totalIncome: number;
  };
  products: Array<{ name: string; kind: 'CORTESIA' | 'ADICIONAL' | 'YAPA'; quantity: number; amount: number }>;
};
type Analytics = {
  period: 'day' | 'week' | 'month';
  trends: Array<{ label: string; people: number; stayIncome: number; productIncome: number; total: number }>;
  topCourtesy: Array<{ name: string; quantity: number }>;
  topAdditional: Array<{ name: string; quantity: number }>;
  peakHours: Array<{ hour: string; people: number }>;
};

const money = (value: number) => `Bs ${Number(value || 0).toFixed(2)}`;
const dateTime = (value?: string | null) => value ? new Intl.DateTimeFormat('es-BO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'En curso';

export default function ReportsPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<'turn' | 'analytics'>('turn');
  const [pdfPreview, setPdfPreview] = useState<{ url: string; name: string } | null>(null);
  const pdfFrame = useRef<HTMLIFrameElement>(null);
  const showAnalyticsError = useCallback((message: string) => setError(message), []);

  const loadReport = useCallback(async (shiftId: string) => {
    if (!shiftId) return;
    try {
      setLoading(true); setError(null);
      setReport(await apiFetch<Report>(`/cash/${shiftId}/report/data`));
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo cargar el reporte del turno'));
      setReport(null);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    apiFetch<{ shifts: Shift[] }>('/cash/history?limit=100')
      .then((data) => {
        const available = data.shifts || [];
        setShifts(available);
        if (available[0]) { setSelectedShiftId(available[0].id); void loadReport(available[0].id); }
        else setLoading(false);
      })
      .catch((err) => { setError(getErrorMessage(err, 'No se pudo cargar el historial de turnos')); setLoading(false); });
  }, [loadReport]);

  const selectedShift = useMemo(() => shifts.find((shift) => shift.id === selectedShiftId), [shifts, selectedShiftId]);

  const getReportFile = async (format: 'xlsx' | 'pdf') => {
    if (!selectedShiftId) return;
    try {
      setExporting(format); setError(null);
      const response = await fetch(`/api/cash/${selectedShiftId}/report?format=${format}`, { credentials: 'include' });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.message || 'No se pudo generar el archivo');
      const blob = await response.blob();
      const name = response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/)?.[1] || `reporte-turno.${format}`;
      return { blob, name };
    } catch (err) { setError(getErrorMessage(err, 'No se pudo exportar el reporte')); }
    finally { setExporting(null); }
  };

  const downloadExcel = async () => {
    const file = await getReportFile('xlsx');
    if (!file) return;
    const url = URL.createObjectURL(file.blob); const anchor = document.createElement('a');
    anchor.href = url; anchor.download = file.name; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
  };

  const openPdfPreview = async () => {
    const file = await getReportFile('pdf');
    if (!file) return;
    if (pdfPreview) URL.revokeObjectURL(pdfPreview.url);
    setPdfPreview({ url: URL.createObjectURL(file.blob), name: file.name });
  };

  const closePdfPreview = () => {
    if (pdfPreview) URL.revokeObjectURL(pdfPreview.url);
    setPdfPreview(null);
  };

  return (
    <div className="relative min-w-0 space-y-6 overflow-x-hidden pb-10 text-slate-100">
      <div className="min-w-0 space-y-6">
        <header className="flex min-w-0 flex-col gap-4 rounded-[1.8rem] border border-white/10 bg-[#111a2e] p-4 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-xs font-black uppercase tracking-[.18em] text-[#7dd3fc]">Administración</p><h1 className="mt-1 text-2xl font-black tracking-tight">Reportes por turno</h1><p className="mt-1 text-sm text-slate-400">Ventas, atención y consumos conciliados desde los cobros registrados.</p></div>
          <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <button onClick={downloadExcel} disabled={!report || exporting !== null} className="inline-flex min-w-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-black text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 sm:px-4"><FileSpreadsheet className="h-4 w-4 shrink-0" />{exporting === 'xlsx' ? 'Generando...' : 'Exportar Excel'}</button>
            <button onClick={openPdfPreview} disabled={!report || exporting !== null} className="inline-flex min-w-0 items-center justify-center gap-2 rounded-xl bg-rose-500 px-3 py-2.5 text-xs font-black text-white transition hover:bg-rose-400 disabled:opacity-50 sm:px-4"><FileText className="h-4 w-4 shrink-0" />{exporting === 'pdf' ? 'Preparando...' : 'Ver PDF e imprimir'}</button>
          </div>
        </header>

        <div className="grid w-full grid-cols-2 rounded-xl border border-white/10 bg-[#111a2e] p-1 sm:inline-grid sm:w-auto">
          <button onClick={() => setSection('turn')} className={`min-w-0 rounded-lg px-2 py-2 text-[11px] font-black transition sm:px-4 sm:text-xs ${section === 'turn' ? 'bg-[#7c5cff] text-white' : 'text-slate-400 hover:text-white'}`}>Resumen por turno</button>
          <button onClick={() => setSection('analytics')} className={`min-w-0 rounded-lg px-2 py-2 text-[11px] font-black transition sm:px-4 sm:text-xs ${section === 'analytics' ? 'bg-[#7c5cff] text-white' : 'text-slate-400 hover:text-white'}`}>Gráficas y tendencias</button>
        </div>

        {section === 'turn' ? <section className="grid min-w-0 gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
          <aside className="min-w-0 rounded-[1.5rem] border border-white/8 bg-[#111a2e] p-4">
            <label className="mb-3 block text-xs font-black uppercase tracking-wider text-slate-400">Selecciona un turno</label>
            <select value={selectedShiftId} onChange={(event) => { setSelectedShiftId(event.target.value); void loadReport(event.target.value); }} className="mb-4 block min-w-0 w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[#7c5cff]">
              {shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.shiftType} - {dateTime(shift.openedAt)}</option>)}
            </select>
            {selectedShift && <div className="space-y-2 rounded-xl bg-[#09101c] p-3 text-xs text-slate-400"><p><span className="text-slate-500">Estado:</span> <strong className={selectedShift.status === 'ABIERTO' ? 'text-amber-300' : 'text-emerald-300'}>{selectedShift.status}</strong></p><p><span className="text-slate-500">Responsable:</span> {selectedShift.openedBy?.username || 'Sin dato'}</p><p><span className="text-slate-500">Cierre:</span> {dateTime(selectedShift.closedAt)}</p></div>}
          </aside>

          <div className="min-w-0 space-y-5">
            {error && <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</div>}
            {loading ? <div className="rounded-[1.5rem] border border-white/8 bg-[#111a2e] p-12 text-center text-sm text-slate-400">Cargando reporte...</div> : !report ? <div className="rounded-[1.5rem] border border-white/8 bg-[#111a2e] p-12 text-center text-sm text-slate-400">No hay turnos disponibles para reportar.</div> : <>
              <div className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4">
                <Metric icon={<Users className="h-5 w-5" />} label="Personas atendidas" value={report.summary.people} tone="sky" />
                <Metric icon={<BarChart3 className="h-5 w-5" />} label="Grupos atendidos" value={report.summary.groups} tone="violet" />
                <Metric icon={<Receipt className="h-5 w-5" />} label="Adicionales vendidos" value={report.summary.additionalCount} tone="emerald" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Income
                  label="Ingresos por estadía"
                  value={report.summary.stayIncome}
                  cash={report.summary.stayIncomeCash}
                  qr={report.summary.stayIncomeQr}
                  description="Tiempo de permanencia"
                />
                <Income
                  label="Ingresos por productos"
                  value={report.summary.productIncome}
                  cash={report.summary.productIncomeCash}
                  qr={report.summary.productIncomeQr}
                  description="Adicionales y agrandados"
                />
                <Income
                  label="Ingresos por TV"
                  value={report.summary.tvIncome}
                  cash={report.summary.tvIncomeCash}
                  qr={report.summary.tvIncomeQr}
                  description="Cargos por uso de TV"
                />
                <Income
                  label="Total vendido"
                  value={report.summary.totalIncome}
                  cash={report.summary.totalCash}
                  qr={report.summary.totalQr}
                  description="Ingresos consolidados del turno"
                  total
                />
              </div>
              <SummaryTable report={report} />
              <ProductDetailTable products={report.products} />
            </>}
          </div>
        </section> : <AnalyticsPanel onError={showAnalyticsError} />}
      </div>
      {pdfPreview && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
        <div className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#111a2e] shadow-2xl">
          <header className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
            <div><h2 className="font-black">Vista previa del reporte</h2><p className="mt-0.5 text-xs text-slate-400">Revísalo antes de imprimirlo o descargarlo.</p></div>
            <button onClick={closePdfPreview} className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="Cerrar vista previa"><X className="h-5 w-5" /></button>
          </header>
          <iframe ref={pdfFrame} src={pdfPreview.url} title="Vista previa del reporte PDF" className="min-h-0 flex-1 bg-white" />
          <footer className="flex flex-wrap justify-end gap-2 border-t border-white/10 px-5 py-3">
            <a href={pdfPreview.url} download={pdfPreview.name} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-xs font-black text-slate-200 transition hover:bg-white/10"><Download className="h-4 w-4" />Descargar PDF</a>
            <button onClick={() => pdfFrame.current?.contentWindow?.print()} className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-black text-white transition hover:bg-rose-400"><Printer className="h-4 w-4" />Imprimir</button>
          </footer>
        </div>
      </div>}
    </div>
  );
}

function SummaryTable({ report }: { report: Report }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-[1.5rem] border border-white/8 bg-[#111a2e]">
      <div className="border-b border-white/8 px-4 py-4 sm:px-5">
        <h2 className="font-black text-base sm:text-lg">Resumen del turno y desglose de ingresos</h2>
        <p className="mt-1 text-xs text-slate-400">
          Desglose obligatorio dividido entre Efectivo y QR, tal como se exporta a Excel y PDF.
        </p>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/5 bg-[#09101c] p-3">
            <span className="text-[11px] font-bold text-slate-400">Personas atendidas</span>
            <p className="mt-1 font-mono text-xl font-black text-sky-200">{report.summary.people}</p>
          </div>
          <div className="rounded-xl border border-white/5 bg-[#09101c] p-3">
            <span className="text-[11px] font-bold text-slate-400">Grupos atendidos</span>
            <p className="mt-1 font-mono text-xl font-black text-violet-200">{report.summary.groups}</p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-xl border border-white/5 bg-[#09101c] p-3">
            <span className="text-[11px] font-bold text-slate-400">Adicionales vendidos</span>
            <p className="mt-1 font-mono text-xl font-black text-emerald-200">{report.summary.additionalCount}</p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#09101c]">
          <table className="w-full min-w-[500px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.03] text-[11px] font-black uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Concepto</th>
                <th className="px-4 py-3 text-right text-emerald-400">Efectivo</th>
                <th className="px-4 py-3 text-right text-sky-400">QR</th>
                <th className="px-4 py-3 text-right text-white">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-mono text-xs sm:text-sm">
              <tr className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 font-sans font-bold text-slate-200">Tiempo de estadía</td>
                <td className="px-4 py-3 text-right text-emerald-300">{money(report.summary.stayIncomeCash || 0)}</td>
                <td className="px-4 py-3 text-right text-sky-300">{money(report.summary.stayIncomeQr || 0)}</td>
                <td className="px-4 py-3 text-right font-black text-white">{money(report.summary.stayIncome)}</td>
              </tr>
              <tr className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 font-sans font-bold text-slate-200">Venta de productos</td>
                <td className="px-4 py-3 text-right text-emerald-300">{money(report.summary.productIncomeCash || 0)}</td>
                <td className="px-4 py-3 text-right text-sky-300">{money(report.summary.productIncomeQr || 0)}</td>
                <td className="px-4 py-3 text-right font-black text-white">{money(report.summary.productIncome)}</td>
              </tr>
              {Number(report.summary.tvIncome || 0) > 0 && (
                <tr className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-sans font-bold text-slate-200">Ingresos por TV</td>
                  <td className="px-4 py-3 text-right text-emerald-300">{money(report.summary.tvIncomeCash || 0)}</td>
                  <td className="px-4 py-3 text-right text-sky-300">{money(report.summary.tvIncomeQr || 0)}</td>
                  <td className="px-4 py-3 text-right font-black text-white">{money(report.summary.tvIncome)}</td>
                </tr>
              )}
              <tr className="border-t-2 border-emerald-400/30 bg-emerald-400/10 font-black">
                <td className="px-4 py-3 font-sans text-emerald-200">TOTAL VENDIDO</td>
                <td className="px-4 py-3 text-right text-emerald-300">{money(report.summary.totalCash || 0)}</td>
                <td className="px-4 py-3 text-right text-sky-300">{money(report.summary.totalQr || 0)}</td>
                <td className="px-4 py-3 text-right text-emerald-200">{money(report.summary.totalIncome)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function ProductDetailTable({ products }: { products: Report['products'] }) {
  const courtesy = products.filter((product) => product.kind !== 'ADICIONAL');
  const additional = products.filter((product) => product.kind === 'ADICIONAL');
  const rows = Math.max(courtesy.length, additional.length);

  return <section className="min-w-0 overflow-hidden rounded-[1.5rem] border border-white/8 bg-[#111a2e]">
    <div className="border-b border-white/8 px-4 py-4 sm:px-5"><h2 className="font-black">Detalle de productos</h2><p className="mt-1 text-xs text-slate-400">Cantidad por producto, separando beneficios y adicionales.</p></div>
    {rows === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-500">No se registraron productos en este turno.</p> : <div className="p-3 sm:p-4"><table className="w-full table-fixed border-collapse text-left text-[10px] sm:text-sm"><colgroup><col className="w-[39%]" /><col className="w-[11%]" /><col className="w-[39%]" /><col className="w-[11%]" /></colgroup><thead><tr className="text-center text-[10px] font-black"><th colSpan={2} className="border border-menu-cortesia/30 bg-menu-cortesia/15 px-1 py-2 text-menu-cortesia">CORTESÍA / YAPA</th><th colSpan={2} className="border border-menu-adicional/30 bg-menu-adicional/15 px-1 py-2 text-menu-adicional">ADICIONAL</th></tr><tr className="uppercase tracking-wide text-slate-500"><th className="border border-white/10 bg-[#09101c] px-1.5 py-2">Producto</th><th className="border border-white/10 bg-[#09101c] px-1 py-2 text-center">Cant.</th><th className="border border-white/10 bg-[#09101c] px-1.5 py-2">Producto</th><th className="border border-white/10 bg-[#09101c] px-1 py-2 text-center">Cant.</th></tr></thead><tbody>{Array.from({ length: rows }, (_, index) => { const courtesyProduct = courtesy[index]; const additionalProduct = additional[index]; return <tr key={`${courtesyProduct?.name || 'empty'}-${additionalProduct?.name || 'empty'}-${index}`} className="odd:bg-white/[0.025]"><td className="break-words border border-white/8 px-1.5 py-2 font-bold text-slate-200 sm:px-3">{courtesyProduct?.kind === 'YAPA' ? 'Yapa · ' + courtesyProduct.name : courtesyProduct?.name}</td><td className="border border-white/8 px-1 py-2 text-center font-mono font-black text-menu-cortesia">{courtesyProduct?.quantity || ''}</td><td className="break-words border border-white/8 px-1.5 py-2 font-bold text-slate-200 sm:px-3">{additionalProduct?.name || ''}</td><td className="border border-white/8 px-1 py-2 text-center font-mono font-black text-menu-adicional">{additionalProduct?.quantity || ''}</td></tr>; })}</tbody></table></div>}
  </section>;
}

function AnalyticsPanel({ onError }: { onError: (message: string) => void }) {
  return <section className="space-y-5">
    <div className="rounded-[1.4rem] border border-white/8 bg-[#111a2e] p-4"><h2 className="font-black">Análisis de demanda y consumo</h2><p className="mt-1 text-xs text-slate-400">Cada gráfica tiene su propio período y rango de fechas; cambiar una no modifica las demás.</p></div>
    <section className="grid gap-5 lg:grid-cols-2"><AnalyticsChart title="Ingresos por período" subtitle="Eje X: fecha o período. Eje Y: bolivianos vendidos." select={(data) => data.trends.map((row) => ({ label: row.label, value: row.total, display: money(row.total) }))} color="from-emerald-300 to-emerald-500" onError={onError} /><AnalyticsChart title="Horas con más personas atendidas" subtitle="Eje X: hora de inicio. Eje Y: personas atendidas durante la semana elegida." select={(data) => data.peakHours.map((row) => ({ label: row.hour, value: row.people, display: `${row.people} personas` }))} color="from-sky-300 to-sky-500" weeklyHours onError={onError} /></section>
    <section className="grid gap-5 lg:grid-cols-2"><AnalyticsChart title="Cortesías más solicitadas" subtitle="Eje X: producto. Eje Y: unidades pedidas no canceladas." select={(data) => data.topCourtesy.map((row) => ({ label: row.name, value: row.quantity, display: `${row.quantity} unidades` }))} color="from-menu-cortesia to-menu-cortesia/70" empty="Aún no hay cortesías solicitadas en este período." onError={onError} /><AnalyticsChart title="Adicionales más vendidos" subtitle="Eje X: producto. Eje Y: unidades vendidas." select={(data) => data.topAdditional.map((row) => ({ label: row.name, value: row.quantity, display: `${row.quantity} unidades` }))} color="from-menu-adicional to-menu-adicional/70" empty="Aún no hay adicionales vendidos en este período." onError={onError} /></section>
  </section>;
}

function AnalyticsChart({ title, subtitle, select, color, empty = 'No hay datos para este período.', weeklyHours = false, onError }: { title: string; subtitle: string; select: (data: Analytics) => Array<{ label: string; value: number; display: string }>; color: string; empty?: string; weeklyHours?: boolean; onError: (message: string) => void }) {
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('day');
  const [customRange, setCustomRange] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedWeek, setSelectedWeek] = useState(() => currentIsoWeek());
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const monthEnd = selectedMonth ? new Date(Number(selectedMonth.slice(0, 4)), Number(selectedMonth.slice(5, 7)), 0).getDate() : 0;
    const selectedMonthRange = period === 'week' && selectedMonth ? `&from=${selectedMonth}-01&to=${selectedMonth}-${String(monthEnd).padStart(2, '0')}` : '';
    const selectedYearRange = period === 'month' && /^\d{4}$/.test(selectedYear) ? `&from=${selectedYear}-01-01&to=${selectedYear}-12-31` : '';
    const weekRange = weeklyHours ? isoWeekRange(selectedWeek) : null;
    const selectedWeekRange = weekRange ? `&from=${weekRange.from}&to=${weekRange.to}` : '';
    const range = selectedWeekRange || (customRange && from && to ? `&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}` : selectedMonthRange || selectedYearRange);
    setLoading(true);
    apiFetch<Analytics>(`/cash/analytics?period=${period}${range}`, { signal: controller.signal })
      .then(setData)
      .catch((err) => { if (err.name !== 'AbortError') onError(getErrorMessage(err, 'No se pudo cargar la gráfica')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [period, customRange, from, to, selectedWeek, selectedMonth, selectedYear, weeklyHours, onError]);

  const rows = data ? select(data) : [];
  const max = Math.max(...rows.map((row) => row.value), 1);
  const selectedWeekInfo = isoWeekRange(selectedWeek);
  return <section className="min-w-0 rounded-[1.5rem] border border-white/8 bg-[#111a2e] p-4 sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h3 className="font-black">{title}</h3><p className="mt-1 text-xs text-slate-400">{subtitle}</p></div>{!weeklyHours && <button onClick={() => setCustomRange((value) => !value)} className={`self-start rounded-lg px-3 py-2 text-[10px] font-black ${customRange ? 'bg-[#7c5cff] text-white' : 'bg-[#09101c] text-slate-400'}`}>{customRange ? 'Usar período' : 'Elegir rango'}</button>}</div>{weeklyHours ? <div className="mt-4"><label className="block text-[10px] font-bold text-slate-400">Semana que deseas analizar<input type="week" value={selectedWeek} onChange={(event) => setSelectedWeek(event.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label>{selectedWeekInfo && <p className="mt-2 rounded-lg bg-sky-400/10 px-3 py-2 text-[10px] font-bold text-sky-200">Rango: {formatWeekRange(selectedWeekInfo.from, selectedWeekInfo.to)} · Mes: {formatMonth(selectedWeekInfo.from)}</p>}</div> : <><div className="mt-4 flex w-full gap-1 rounded-xl bg-[#09101c] p-1">{([['day', 'Días'], ['week', 'Semanas'], ['month', 'Meses']] as const).map(([value, label]) => <button key={value} onClick={() => setPeriod(value)} className={`flex-1 rounded-lg px-2 py-2 text-[10px] font-bold ${period === value ? 'bg-[#7c5cff] text-white' : 'text-slate-400 hover:text-white'}`}>{label}</button>)}</div>{!customRange && period === 'week' && <label className="mt-3 block text-[10px] font-bold text-slate-400">Mes cuyas semanas quieres comparar<input type="month" value={selectedMonth} onChange={(event) => setSelectedMonth(event.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label>}{!customRange && period === 'month' && <label className="mt-3 block text-[10px] font-bold text-slate-400">Año cuyos meses quieres comparar<input type="number" min="2020" max="2100" value={selectedYear} onChange={(event) => setSelectedYear(event.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label>}{customRange && <div className="mt-3 grid gap-2 sm:grid-cols-2"><label className="text-[10px] font-bold text-slate-400">Desde<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label><label className="text-[10px] font-bold text-slate-400">Hasta<input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label></div>}</>}{loading ? <p className="py-16 text-center text-sm text-slate-500">Calculando gráfica...</p> : rows.length === 0 ? <p className="py-12 text-center text-sm text-slate-500">{empty}</p> : <AnimatedBarChart rows={rows} max={max} color={color} />}</section>;
}

function currentIsoWeek() {
  const today = new Date();
  const utc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const weekday = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function isoWeekRange(value: string) {
  const match = /^(\d{4})-W(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]); const week = Number(match[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const weekday = jan4.getUTCDay() || 7;
  jan4.setUTCDate(jan4.getUTCDate() - weekday + 1 + ((week - 1) * 7));
  const end = new Date(jan4); end.setUTCDate(end.getUTCDate() + 6);
  return { from: jan4.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}

function formatWeekRange(from: string, to: string) {
  const formatter = new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/La_Paz' });
  return `${formatter.format(new Date(`${from}T12:00:00`))} – ${formatter.format(new Date(`${to}T12:00:00`))}`;
}

function formatMonth(date: string) {
  return new Intl.DateTimeFormat('es-BO', { month: 'long', year: 'numeric', timeZone: 'America/La_Paz' }).format(new Date(`${date}T12:00:00`));
}

function AnimatedBarChart({ rows, max, color }: { rows: Array<{ label: string; value: number; display: string }>; max: number; color: string }) {
  const [visible, setVisible] = useState(false);
  const dataKey = rows.map((row) => `${row.label}-${row.value}`).join('|');

  useEffect(() => {
    setVisible(false);
    const frame = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(frame);
  }, [dataKey]);

  return <div className="mt-6 min-w-0 overflow-hidden pb-1"><div className="flex h-56 min-w-0 items-end gap-1 border-b border-l border-white/10 px-1 pt-7 sm:h-64 sm:gap-2 sm:px-3" role="img" aria-label="Gráfica de barras">
    {rows.map((row, index) => {
      const height = row.value > 0 ? Math.max(5, (row.value / max) * 100) : 0;
      return <div key={row.label} className="group flex h-full min-w-0 flex-1 flex-col justify-end" title={`${row.label}: ${row.display}`}>
        <div className="relative flex flex-1 items-end justify-center"><span className={`absolute -top-5 max-w-full truncate text-center text-[9px] font-mono text-slate-400 transition-all duration-500 sm:text-[10px] ${visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`} style={{ transitionDelay: `${index * 55 + 150}ms` }}>{row.display}</span><div className={`w-full max-w-11 rounded-t-md bg-gradient-to-t ${color} shadow-[0_0_18px_rgba(125,211,252,0.18)] transition-[height,filter] duration-700 ease-out group-hover:brightness-125`} style={{ height: visible ? `${height}%` : '0%', transitionDelay: `${index * 55}ms` }} /></div>
        <span className="mt-2 block truncate text-center text-[9px] font-bold text-slate-400 sm:text-[10px]" title={row.label}>{row.label}</span>
      </div>;
    })}
  </div><p className="mt-3 text-center text-[10px] text-slate-500">Pasa el cursor sobre una barra para identificar el dato.</p></div>;
}

function Metric({ icon, label, value, tone }: { icon: ReactNode; label: string; value: number; tone: 'sky' | 'violet' | 'amber' | 'emerald' }) {
  const colors = { sky: 'text-sky-300 bg-sky-400/10', violet: 'text-violet-300 bg-violet-400/10', amber: 'text-amber-300 bg-amber-400/10', emerald: 'text-emerald-300 bg-emerald-400/10' };
  return <div className="min-w-0 rounded-[1.2rem] border border-white/8 bg-[#111a2e] p-3 sm:rounded-[1.35rem] sm:p-4"><div className={`mb-2 inline-flex rounded-lg p-1.5 sm:mb-3 sm:rounded-xl sm:p-2 ${colors[tone]}`}>{icon}</div><p className="min-h-8 text-[11px] font-bold leading-4 text-slate-400 sm:min-h-0 sm:text-xs">{label}</p><p className="mt-1 text-xl font-black sm:text-2xl">{value}</p></div>;
}

function Income({
  label,
  value,
  cash,
  qr,
  description,
  total = false,
}: {
  label: string;
  value: number;
  cash?: number;
  qr?: number;
  description: string;
  total?: boolean;
}) {
  return (
    <div
      className={`rounded-[1.35rem] border p-4 sm:p-5 flex flex-col justify-between ${
        total ? 'border-emerald-400/30 bg-emerald-400/10' : 'border-white/8 bg-[#111a2e]'
      }`}
    >
      <div>
        <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
          <Wallet className="h-4 w-4" />
          {label}
        </div>
        <p className={`mt-2 text-2xl font-black ${total ? 'text-emerald-300' : 'text-white'}`}>{money(value)}</p>
        {cash !== undefined && qr !== undefined && (
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className="inline-flex items-center rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-emerald-300">
              <span className="font-sans text-[10px] uppercase text-emerald-400/80 mr-1">Ef:</span> {money(cash)}
            </span>
            <span className="inline-flex items-center rounded-lg border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 font-mono text-sky-300">
              <span className="font-sans text-[10px] uppercase text-sky-400/80 mr-1">QR:</span> {money(qr)}
            </span>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-500">{description}</p>
    </div>
  );
}
