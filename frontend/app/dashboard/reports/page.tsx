'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BarChart3, Download, FileSpreadsheet, FileText, Printer, Receipt, Users, Wallet, X } from 'lucide-react';
import { consultarApi } from '@/lib/cliente-api';
import { obtenerMensajeError } from '@/lib/errores';

type Turno = {
  id: string;
  shiftType: 'MANANA' | 'TARDE';
  status: 'ABIERTO' | 'CERRADO';
  openedAt: string;
  closedAt: string | null;
  totalSales: number | null;
  openedBy?: { username: string } | null;
};

type Reporte = {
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
type Estadisticas = {
  period: 'day' | 'week' | 'month';
  trends: Array<{ label: string; people: number; stayIncome: number; productIncome: number; total: number }>;
  topCourtesy: Array<{ name: string; quantity: number }>;
  topAdditional: Array<{ name: string; quantity: number }>;
  peakHours: Array<{ hour: string; people: number }>;
};

const formatearImporte = (valor: number) => `Bs ${Number(valor || 0).toFixed(2)}`;
const formatearFechaHora = (valor?: string | null) => valor ? new Intl.DateTimeFormat('es-BO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(valor)) : 'En curso';

export default function PaginaReportes() {
  const [turnos, establecerTurnos] = useState<Turno[]>([]);
  const [idTurnoSeleccionado, seleccionarTurno] = useState('');
  const [reporte, establecerReporte] = useState<Reporte | null>(null);
  const [cargando, establecerCargando] = useState(true);
  const [exportando, establecerExportando] = useState<'xlsx' | 'pdf' | null>(null);
  const [error, establecerError] = useState<string | null>(null);
  const [seccion, establecerSeccion] = useState<'turn' | 'analytics'>('turn');
  const [vistaPreviaPdf, establecerVistaPreviaPdf] = useState<{ url: string; name: string } | null>(null);
  const marcoPdf = useRef<HTMLIFrameElement>(null);
  const mostrarErrorEstadisticas = useCallback((mensaje: string) => establecerError(mensaje), []);

  // El reporte en pantalla usa los totales calculados por el backend para el turno seleccionado.
  const cargarReporte = useCallback(async (idTurno: string) => {
    if (!idTurno) return;
    try {
      establecerCargando(true); establecerError(null);
      establecerReporte(await consultarApi<Reporte>(`/cash/${idTurno}/report/data`));
    } catch (errorCapturado) {
      establecerError(obtenerMensajeError(errorCapturado, 'No se pudo cargar el reporte del turno'));
      establecerReporte(null);
    } finally { establecerCargando(false); }
  }, []);

  useEffect(() => {
    consultarApi<{ shifts: Turno[] }>('/cash/history?limit=100')
      .then((datos) => {
        const disponible = datos.shifts || [];
        establecerTurnos(disponible);
        if (disponible[0]) { seleccionarTurno(disponible[0].id); void cargarReporte(disponible[0].id); }
        else establecerCargando(false);
      })
      .catch((errorCapturado) => { establecerError(obtenerMensajeError(errorCapturado, 'No se pudo cargar el historial de turnos')); establecerCargando(false); });
  }, [cargarReporte]);

  const turnoSeleccionado = useMemo(() => turnos.find((turno) => turno.id === idTurnoSeleccionado), [turnos, idTurnoSeleccionado]);

  // PDF y Excel llegan como archivos generados en el servidor. El navegador los descarga o muestra.
  const obtenerArchivoReporte = async (formato: 'xlsx' | 'pdf') => {
    if (!idTurnoSeleccionado) return;
    try {
      establecerExportando(formato); establecerError(null);
      const respuesta = await fetch(`/api/cash/${idTurnoSeleccionado}/report?format=${formato}`, { credentials: 'include' });
      if (!respuesta.ok) throw new Error((await respuesta.json().catch(() => null))?.message || 'No se pudo generar el archivo');
      const blob = await respuesta.blob();
      const nombre = respuesta.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/)?.[1] || `reporte-turno.${formato}`;
      return { blob, name: nombre };
    } catch (errorCapturado) { establecerError(obtenerMensajeError(errorCapturado, 'No se pudo exportar el reporte')); }
    finally { establecerExportando(null); }
  };

  const descargarExcel = async () => {
    const archivo = await obtenerArchivoReporte('xlsx');
    if (!archivo) return;
    const url = URL.createObjectURL(archivo.blob); const enlace = document.createElement('a');
    enlace.href = url; enlace.download = archivo.name; document.body.appendChild(enlace); enlace.click(); enlace.remove(); URL.revokeObjectURL(url);
  };

  const abrirVistaPreviaPdf = async () => {
    const archivo = await obtenerArchivoReporte('pdf');
    if (!archivo) return;
    if (vistaPreviaPdf) URL.revokeObjectURL(vistaPreviaPdf.url);
    establecerVistaPreviaPdf({ url: URL.createObjectURL(archivo.blob), name: archivo.name });
  };

  const cerrarVistaPreviaPdf = () => {
    if (vistaPreviaPdf) URL.revokeObjectURL(vistaPreviaPdf.url);
    establecerVistaPreviaPdf(null);
  };

  return (
    <div className="relative min-w-0 space-y-6 overflow-x-hidden pb-10 text-slate-100">
      <div className="min-w-0 space-y-6">
        <header className="flex min-w-0 flex-col gap-4 rounded-[1.8rem] border border-white/10 bg-[#111a2e] p-4 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-xs font-black uppercase tracking-[.18em] text-[#7dd3fc]">Administración</p><h1 className="mt-1 text-2xl font-black tracking-tight">Reportes por turno</h1><p className="mt-1 text-sm text-slate-400">Ventas, atención y consumos conciliados desde los cobros registrados.</p></div>
          <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <button onClick={descargarExcel} disabled={!reporte || exportando !== null} className="inline-flex min-w-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-black text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 sm:px-4"><FileSpreadsheet className="h-4 w-4 shrink-0" />{exportando === 'xlsx' ? 'Generando...' : 'Exportar Excel'}</button>
            <button onClick={abrirVistaPreviaPdf} disabled={!reporte || exportando !== null} className="inline-flex min-w-0 items-center justify-center gap-2 rounded-xl bg-rose-500 px-3 py-2.5 text-xs font-black text-white transition hover:bg-rose-400 disabled:opacity-50 sm:px-4"><FileText className="h-4 w-4 shrink-0" />{exportando === 'pdf' ? 'Preparando...' : 'Ver PDF e imprimir'}</button>
          </div>
        </header>

        <div className="grid w-full grid-cols-2 rounded-xl border border-white/10 bg-[#111a2e] p-1 sm:inline-grid sm:w-auto">
          <button onClick={() => establecerSeccion('turn')} className={`min-w-0 rounded-lg px-2 py-2 text-[11px] font-black transition sm:px-4 sm:text-xs ${seccion === 'turn' ? 'bg-[#7c5cff] text-white' : 'text-slate-400 hover:text-white'}`}>Resumen por turno</button>
          <button onClick={() => establecerSeccion('analytics')} className={`min-w-0 rounded-lg px-2 py-2 text-[11px] font-black transition sm:px-4 sm:text-xs ${seccion === 'analytics' ? 'bg-[#7c5cff] text-white' : 'text-slate-400 hover:text-white'}`}>Gráficas y tendencias</button>
        </div>

        {seccion === 'turn' ? <section className="grid min-w-0 gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
          <aside className="min-w-0 rounded-[1.5rem] border border-white/8 bg-[#111a2e] p-4">
            <label className="mb-3 block text-xs font-black uppercase tracking-wider text-slate-400">Selecciona un turno</label>
            <select value={idTurnoSeleccionado} onChange={(evento) => { seleccionarTurno(evento.target.value); void cargarReporte(evento.target.value); }} className="mb-4 block min-w-0 w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[#7c5cff]">
              {turnos.map((turno) => <option key={turno.id} value={turno.id}>{turno.shiftType} - {formatearFechaHora(turno.openedAt)}</option>)}
            </select>
            {turnoSeleccionado && <div className="space-y-2 rounded-xl bg-[#09101c] p-3 text-xs text-slate-400"><p><span className="text-slate-500">Estado:</span> <strong className={turnoSeleccionado.status === 'ABIERTO' ? 'text-amber-300' : 'text-emerald-300'}>{turnoSeleccionado.status}</strong></p><p><span className="text-slate-500">Responsable:</span> {turnoSeleccionado.openedBy?.username || 'Sin dato'}</p><p><span className="text-slate-500">Cierre:</span> {formatearFechaHora(turnoSeleccionado.closedAt)}</p></div>}
          </aside>

          <div className="min-w-0 space-y-5">
            {error && <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</div>}
            {cargando ? <div className="rounded-[1.5rem] border border-white/8 bg-[#111a2e] p-12 text-center text-sm text-slate-400">Cargando reporte...</div> : !reporte ? <div className="rounded-[1.5rem] border border-white/8 bg-[#111a2e] p-12 text-center text-sm text-slate-400">No hay turnos disponibles para reportar.</div> : <>
              <div className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4">
                <Metrica icono={<Users className="h-5 w-5" />} etiqueta="Personas atendidas" valor={reporte.summary.people} tono="sky" />
                <Metrica icono={<BarChart3 className="h-5 w-5" />} etiqueta="Grupos atendidos" valor={reporte.summary.groups} tono="violet" />
                <Metrica icono={<Receipt className="h-5 w-5" />} etiqueta="Adicionales vendidos" valor={reporte.summary.additionalCount} tono="emerald" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Ingresos
                  etiqueta="Ingresos por estadía"
                  valor={reporte.summary.stayIncome}
                  efectivo={reporte.summary.stayIncomeCash}
                  qr={reporte.summary.stayIncomeQr}
                  descripcion="Tiempo de permanencia"
                />
                <Ingresos
                  etiqueta="Ingresos por productos"
                  valor={reporte.summary.productIncome}
                  efectivo={reporte.summary.productIncomeCash}
                  qr={reporte.summary.productIncomeQr}
                  descripcion="Adicionales y agrandados"
                />
                <Ingresos
                  etiqueta="Ingresos por TV"
                  valor={reporte.summary.tvIncome}
                  efectivo={reporte.summary.tvIncomeCash}
                  qr={reporte.summary.tvIncomeQr}
                  descripcion="Cargos por uso de TV"
                />
                <Ingresos
                  etiqueta="Total vendido"
                  valor={reporte.summary.totalIncome}
                  efectivo={reporte.summary.totalCash}
                  qr={reporte.summary.totalQr}
                  descripcion="Ingresos consolidados del turno"
                  total
                />
              </div>
              <TablaResumen reporte={reporte} />
              <TablaDetalleProductos productos={reporte.products} />
            </>}
          </div>
        </section> : <PanelEstadisticas alOcurrirError={mostrarErrorEstadisticas} />}
      </div>
      {vistaPreviaPdf && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
        <div className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#111a2e] shadow-2xl">
          <header className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
            <div><h2 className="font-black">Vista previa del reporte</h2><p className="mt-0.5 text-xs text-slate-400">Revísalo antes de imprimirlo o descargarlo.</p></div>
            <button onClick={cerrarVistaPreviaPdf} className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="Cerrar vista previa"><X className="h-5 w-5" /></button>
          </header>
          <iframe ref={marcoPdf} src={vistaPreviaPdf.url} title="Vista previa del reporte PDF" className="min-h-0 flex-1 bg-white" />
          <footer className="flex flex-wrap justify-end gap-2 border-t border-white/10 px-5 py-3">
            <a href={vistaPreviaPdf.url} download={vistaPreviaPdf.name} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-xs font-black text-slate-200 transition hover:bg-white/10"><Download className="h-4 w-4" />Descargar PDF</a>
            <button onClick={() => marcoPdf.current?.contentWindow?.print()} className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-black text-white transition hover:bg-rose-400"><Printer className="h-4 w-4" />Imprimir</button>
          </footer>
        </div>
      </div>}
    </div>
  );
}

function TablaResumen({ reporte }: { reporte: Reporte }) {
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
            <p className="mt-1 font-mono text-xl font-black text-sky-200">{reporte.summary.people}</p>
          </div>
          <div className="rounded-xl border border-white/5 bg-[#09101c] p-3">
            <span className="text-[11px] font-bold text-slate-400">Grupos atendidos</span>
            <p className="mt-1 font-mono text-xl font-black text-violet-200">{reporte.summary.groups}</p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-xl border border-white/5 bg-[#09101c] p-3">
            <span className="text-[11px] font-bold text-slate-400">Adicionales vendidos</span>
            <p className="mt-1 font-mono text-xl font-black text-emerald-200">{reporte.summary.additionalCount}</p>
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
                <td className="px-4 py-3 text-right text-emerald-300">{formatearImporte(reporte.summary.stayIncomeCash || 0)}</td>
                <td className="px-4 py-3 text-right text-sky-300">{formatearImporte(reporte.summary.stayIncomeQr || 0)}</td>
                <td className="px-4 py-3 text-right font-black text-white">{formatearImporte(reporte.summary.stayIncome)}</td>
              </tr>
              <tr className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 font-sans font-bold text-slate-200">Venta de productos</td>
                <td className="px-4 py-3 text-right text-emerald-300">{formatearImporte(reporte.summary.productIncomeCash || 0)}</td>
                <td className="px-4 py-3 text-right text-sky-300">{formatearImporte(reporte.summary.productIncomeQr || 0)}</td>
                <td className="px-4 py-3 text-right font-black text-white">{formatearImporte(reporte.summary.productIncome)}</td>
              </tr>
              {Number(reporte.summary.tvIncome || 0) > 0 && (
                <tr className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-sans font-bold text-slate-200">Ingresos por TV</td>
                  <td className="px-4 py-3 text-right text-emerald-300">{formatearImporte(reporte.summary.tvIncomeCash || 0)}</td>
                  <td className="px-4 py-3 text-right text-sky-300">{formatearImporte(reporte.summary.tvIncomeQr || 0)}</td>
                  <td className="px-4 py-3 text-right font-black text-white">{formatearImporte(reporte.summary.tvIncome)}</td>
                </tr>
              )}
              <tr className="border-t-2 border-emerald-400/30 bg-emerald-400/10 font-black">
                <td className="px-4 py-3 font-sans text-emerald-200">TOTAL VENDIDO</td>
                <td className="px-4 py-3 text-right text-emerald-300">{formatearImporte(reporte.summary.totalCash || 0)}</td>
                <td className="px-4 py-3 text-right text-sky-300">{formatearImporte(reporte.summary.totalQr || 0)}</td>
                <td className="px-4 py-3 text-right text-emerald-200">{formatearImporte(reporte.summary.totalIncome)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function TablaDetalleProductos({ productos }: { productos: Reporte['products'] }) {
  const courtesy = productos.filter((producto) => producto.kind !== 'ADICIONAL');
  const adicional = productos.filter((producto) => producto.kind === 'ADICIONAL');
  const filas = Math.max(courtesy.length, adicional.length);

  return <section className="min-w-0 overflow-hidden rounded-[1.5rem] border border-white/8 bg-[#111a2e]">
    <div className="border-b border-white/8 px-4 py-4 sm:px-5"><h2 className="font-black">Detalle de productos</h2><p className="mt-1 text-xs text-slate-400">Cantidad por producto, separando beneficios y adicionales.</p></div>
    {filas === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-500">No se registraron productos en este turno.</p> : <div className="p-3 sm:p-4"><table className="w-full table-fixed border-collapse text-left text-[10px] sm:text-sm"><colgroup><col className="w-[39%]" /><col className="w-[11%]" /><col className="w-[39%]" /><col className="w-[11%]" /></colgroup><thead><tr className="text-center text-[10px] font-black"><th colSpan={2} className="border border-menu-cortesia/30 bg-menu-cortesia/15 px-1 py-2 text-menu-cortesia">CORTESÍA / YAPA</th><th colSpan={2} className="border border-menu-adicional/30 bg-menu-adicional/15 px-1 py-2 text-menu-adicional">ADICIONAL</th></tr><tr className="uppercase tracking-wide text-slate-500"><th className="border border-white/10 bg-[#09101c] px-1.5 py-2">Producto</th><th className="border border-white/10 bg-[#09101c] px-1 py-2 text-center">Cant.</th><th className="border border-white/10 bg-[#09101c] px-1.5 py-2">Producto</th><th className="border border-white/10 bg-[#09101c] px-1 py-2 text-center">Cant.</th></tr></thead><tbody>{Array.from({ length: filas }, (_, indice) => { const productoCortesia = courtesy[indice]; const productoAdicional = adicional[indice]; return <tr key={`${productoCortesia?.name || 'empty'}-${productoAdicional?.name || 'empty'}-${indice}`} className="odd:bg-white/[0.025]"><td className="break-words border border-white/8 px-1.5 py-2 font-bold text-slate-200 sm:px-3">{productoCortesia?.kind === 'YAPA' ? 'Yapa · ' + productoCortesia.name : productoCortesia?.name}</td><td className="border border-white/8 px-1 py-2 text-center font-mono font-black text-menu-cortesia">{productoCortesia?.quantity || ''}</td><td className="break-words border border-white/8 px-1.5 py-2 font-bold text-slate-200 sm:px-3">{productoAdicional?.name || ''}</td><td className="border border-white/8 px-1 py-2 text-center font-mono font-black text-menu-adicional">{productoAdicional?.quantity || ''}</td></tr>; })}</tbody></table></div>}
  </section>;
}

function PanelEstadisticas({ alOcurrirError }: { alOcurrirError: (mensaje: string) => void }) {
  return <section className="space-y-5">
    <div className="rounded-[1.4rem] border border-white/8 bg-[#111a2e] p-4"><h2 className="font-black">Análisis de demanda y consumo</h2><p className="mt-1 text-xs text-slate-400">Cada gráfica tiene su propio período y rango de fechas; cambiar una no modifica las demás.</p></div>
    <section className="grid gap-5 lg:grid-cols-2"><GraficaEstadistica titulo="Ingresos por período" subtitulo="Eje X: fecha o período. Eje Y: bolivianos vendidos." seleccionar={(datos) => datos.trends.map((fila) => ({ label: fila.label, value: fila.total, display: formatearImporte(fila.total) }))} color="from-emerald-300 to-emerald-500" alOcurrirError={alOcurrirError} /><GraficaEstadistica titulo="Horas con más personas atendidas" subtitulo="Eje X: hora de inicio. Eje Y: personas atendidas durante la semana elegida." seleccionar={(datos) => datos.peakHours.map((fila) => ({ label: fila.hour, value: fila.people, display: `${fila.people} personas` }))} color="from-sky-300 to-sky-500" horasSemanales alOcurrirError={alOcurrirError} /></section>
    <section className="grid gap-5 lg:grid-cols-2"><GraficaEstadistica titulo="Cortesías más solicitadas" subtitulo="Eje X: producto. Eje Y: unidades pedidas no canceladas." seleccionar={(datos) => datos.topCourtesy.map((fila) => ({ label: fila.name, value: fila.quantity, display: `${fila.quantity} unidades` }))} color="from-menu-cortesia to-menu-cortesia/70" vacio="Aún no hay cortesías solicitadas en este período." alOcurrirError={alOcurrirError} /><GraficaEstadistica titulo="Adicionales más vendidos" subtitulo="Eje X: producto. Eje Y: unidades vendidas." seleccionar={(datos) => datos.topAdditional.map((fila) => ({ label: fila.name, value: fila.quantity, display: `${fila.quantity} unidades` }))} color="from-menu-adicional to-menu-adicional/70" vacio="Aún no hay adicionales vendidos en este período." alOcurrirError={alOcurrirError} /></section>
  </section>;
}

function GraficaEstadistica({ titulo, subtitulo, seleccionar, color, vacio = 'No hay datos para este período.', horasSemanales = false, alOcurrirError }: { titulo: string; subtitulo: string; seleccionar: (datos: Estadisticas) => Array<{ label: string; value: number; display: string }>; color: string; vacio?: string; horasSemanales?: boolean; alOcurrirError: (mensaje: string) => void }) {
  const [periodo, establecerPeriodo] = useState<'day' | 'week' | 'month'>('day');
  const [rangoPersonalizado, establecerRangoPersonalizado] = useState(false);
  const [desde, establecerDesde] = useState('');
  const [hasta, establecerHasta] = useState('');
  const [semanaSeleccionada, establecerSemanaSeleccionada] = useState(() => semanaIsoActual());
  const [mesSeleccionado, establecerMesSeleccionado] = useState(() => new Date().toISOString().slice(0, 7));
  const [anioSeleccionado, establecerAnioSeleccionado] = useState(() => String(new Date().getFullYear()));
  const [datos, establecerDatos] = useState<Estadisticas | null>(null);
  const [cargando, establecerCargando] = useState(true);

  useEffect(() => {
    const controlador = new AbortController();
    const finMes = mesSeleccionado ? new Date(Number(mesSeleccionado.slice(0, 4)), Number(mesSeleccionado.slice(5, 7)), 0).getDate() : 0;
    const rangoMesSeleccionado = periodo === 'week' && mesSeleccionado ? `&from=${mesSeleccionado}-01&to=${mesSeleccionado}-${String(finMes).padStart(2, '0')}` : '';
    const rangoAnioSeleccionado = periodo === 'month' && /^\d{4}$/.test(anioSeleccionado) ? `&from=${anioSeleccionado}-01-01&to=${anioSeleccionado}-12-31` : '';
    const rangoSemana = horasSemanales ? rangoSemanaIso(semanaSeleccionada) : null;
    const rangoSemanaSeleccionada = rangoSemana ? `&from=${rangoSemana.from}&to=${rangoSemana.to}` : '';
    const rango = rangoSemanaSeleccionada || (rangoPersonalizado && desde && hasta ? `&from=${encodeURIComponent(desde)}&to=${encodeURIComponent(hasta)}` : rangoMesSeleccionado || rangoAnioSeleccionado);
    establecerCargando(true);
    consultarApi<Estadisticas>(`/cash/analytics?period=${periodo}${rango}`, { signal: controlador.signal })
      .then(establecerDatos)
      .catch((errorCapturado) => { if (errorCapturado.name !== 'AbortError') alOcurrirError(obtenerMensajeError(errorCapturado, 'No se pudo cargar la gráfica')); })
      .finally(() => { if (!controlador.signal.aborted) establecerCargando(false); });
    return () => controlador.abort();
  }, [periodo, rangoPersonalizado, desde, hasta, semanaSeleccionada, mesSeleccionado, anioSeleccionado, horasSemanales, alOcurrirError]);

  const filas = datos ? seleccionar(datos) : [];
  const maximo = Math.max(...filas.map((fila) => fila.value), 1);
  const datosSemanaSeleccionada = rangoSemanaIso(semanaSeleccionada);
  return <section className="min-w-0 rounded-[1.5rem] border border-white/8 bg-[#111a2e] p-4 sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h3 className="font-black">{titulo}</h3><p className="mt-1 text-xs text-slate-400">{subtitulo}</p></div>{!horasSemanales && <button onClick={() => establecerRangoPersonalizado((valor) => !valor)} className={`self-start rounded-lg px-3 py-2 text-[10px] font-black ${rangoPersonalizado ? 'bg-[#7c5cff] text-white' : 'bg-[#09101c] text-slate-400'}`}>{rangoPersonalizado ? 'Usar período' : 'Elegir rango'}</button>}</div>{horasSemanales ? <div className="mt-4"><label className="block text-[10px] font-bold text-slate-400">Semana que deseas analizar<input type="week" value={semanaSeleccionada} onChange={(evento) => establecerSemanaSeleccionada(evento.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label>{datosSemanaSeleccionada && <p className="mt-2 rounded-lg bg-sky-400/10 px-3 py-2 text-[10px] font-bold text-sky-200">Rango: {formatearRangoSemana(datosSemanaSeleccionada.from, datosSemanaSeleccionada.to)} · Mes: {formatearMes(datosSemanaSeleccionada.from)}</p>}</div> : <><div className="mt-4 flex w-full gap-1 rounded-xl bg-[#09101c] p-1">{([['day', 'Días'], ['week', 'Semanas'], ['month', 'Meses']] as const).map(([valor, etiqueta]) => <button key={valor} onClick={() => establecerPeriodo(valor)} className={`flex-1 rounded-lg px-2 py-2 text-[10px] font-bold ${periodo === valor ? 'bg-[#7c5cff] text-white' : 'text-slate-400 hover:text-white'}`}>{etiqueta}</button>)}</div>{!rangoPersonalizado && periodo === 'week' && <label className="mt-3 block text-[10px] font-bold text-slate-400">Mes cuyas semanas quieres comparar<input type="month" value={mesSeleccionado} onChange={(evento) => establecerMesSeleccionado(evento.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label>}{!rangoPersonalizado && periodo === 'month' && <label className="mt-3 block text-[10px] font-bold text-slate-400">Año cuyos meses quieres comparar<input type="number" min="2020" max="2100" value={anioSeleccionado} onChange={(evento) => establecerAnioSeleccionado(evento.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label>}{rangoPersonalizado && <div className="mt-3 grid gap-2 sm:grid-cols-2"><label className="text-[10px] font-bold text-slate-400">Desde<input type="date" value={desde} onChange={(evento) => establecerDesde(evento.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label><label className="text-[10px] font-bold text-slate-400">Hasta<input type="date" value={hasta} min={desde || undefined} onChange={(evento) => establecerHasta(evento.target.value)} className="mt-1 block w-full rounded-lg border border-white/10 bg-[#09101c] px-2 py-2 text-xs text-white outline-none" /></label></div>}</>}{cargando ? <p className="py-16 text-center text-sm text-slate-500">Calculando gráfica...</p> : filas.length === 0 ? <p className="py-12 text-center text-sm text-slate-500">{vacio}</p> : <GraficaBarrasAnimada filas={filas} maximo={maximo} color={color} />}</section>;
}

function semanaIsoActual() {
  const hoy = new Date();
  const utc = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()));
  const diaSemana = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - diaSemana);
  const inicioAnio = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const semana = Math.ceil((((utc.getTime() - inicioAnio.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(semana).padStart(2, '0')}`;
}

function rangoSemanaIso(valor: string) {
  const coincidencia = /^(\d{4})-W(\d{2})$/.exec(valor);
  if (!coincidencia) return null;
  const anio = Number(coincidencia[1]); const semana = Number(coincidencia[2]);
  const cuatroDeEnero = new Date(Date.UTC(anio, 0, 4));
  const diaSemana = cuatroDeEnero.getUTCDay() || 7;
  cuatroDeEnero.setUTCDate(cuatroDeEnero.getUTCDate() - diaSemana + 1 + ((semana - 1) * 7));
  const fin = new Date(cuatroDeEnero); fin.setUTCDate(fin.getUTCDate() + 6);
  return { from: cuatroDeEnero.toISOString().slice(0, 10), to: fin.toISOString().slice(0, 10) };
}

function formatearRangoSemana(desde: string, hasta: string) {
  const formateador = new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/La_Paz' });
  return `${formateador.format(new Date(`${desde}T12:00:00`))} – ${formateador.format(new Date(`${hasta}T12:00:00`))}`;
}

function formatearMes(fecha: string) {
  return new Intl.DateTimeFormat('es-BO', { month: 'long', year: 'numeric', timeZone: 'America/La_Paz' }).format(new Date(`${fecha}T12:00:00`));
}

function GraficaBarrasAnimada({ filas, maximo, color }: { filas: Array<{ label: string; value: number; display: string }>; maximo: number; color: string }) {
  const [visible, establecerVisible] = useState(false);
  const claveDatos = filas.map((fila) => `${fila.label}-${fila.value}`).join('|');

  useEffect(() => {
    establecerVisible(false);
    const marco = requestAnimationFrame(() => establecerVisible(true));
    return () => cancelAnimationFrame(marco);
  }, [claveDatos]);

  return <div className="mt-6 min-w-0 overflow-hidden pb-1"><div className="flex h-56 min-w-0 items-end gap-1 border-b border-l border-white/10 px-1 pt-7 sm:h-64 sm:gap-2 sm:px-3" role="img" aria-label="Gráfica de barras">
    {filas.map((fila, indice) => {
      const altura = fila.value > 0 ? Math.max(5, (fila.value / maximo) * 100) : 0;
      return <div key={fila.label} className="group flex h-full min-w-0 flex-1 flex-col justify-end" title={`${fila.label}: ${fila.display}`}>
        <div className="relative flex flex-1 items-end justify-center"><span className={`absolute -top-5 max-w-full truncate text-center text-[9px] font-mono text-slate-400 transition-all duration-500 sm:text-[10px] ${visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`} style={{ transitionDelay: `${indice * 55 + 150}ms` }}>{fila.display}</span><div className={`w-full max-w-11 rounded-t-md bg-gradient-to-t ${color} shadow-[0_0_18px_rgba(125,211,252,0.18)] transition-[height,filter] duration-700 ease-out group-hover:brightness-125`} style={{ height: visible ? `${altura}%` : '0%', transitionDelay: `${indice * 55}ms` }} /></div>
        <span className="mt-2 block truncate text-center text-[9px] font-bold text-slate-400 sm:text-[10px]" title={fila.label}>{fila.label}</span>
      </div>;
    })}
  </div><p className="mt-3 text-center text-[10px] text-slate-500">Pasa el cursor sobre una barra para identificar el dato.</p></div>;
}

function Metrica({ icono, etiqueta, valor, tono }: { icono: ReactNode; etiqueta: string; valor: number; tono: 'sky' | 'violet' | 'amber' | 'emerald' }) {
  const colores = { sky: 'text-sky-300 bg-sky-400/10', violet: 'text-violet-300 bg-violet-400/10', amber: 'text-amber-300 bg-amber-400/10', emerald: 'text-emerald-300 bg-emerald-400/10' };
  return <div className="min-w-0 rounded-[1.2rem] border border-white/8 bg-[#111a2e] p-3 sm:rounded-[1.35rem] sm:p-4"><div className={`mb-2 inline-flex rounded-lg p-1.5 sm:mb-3 sm:rounded-xl sm:p-2 ${colores[tono]}`}>{icono}</div><p className="min-h-8 text-[11px] font-bold leading-4 text-slate-400 sm:min-h-0 sm:text-xs">{etiqueta}</p><p className="mt-1 text-xl font-black sm:text-2xl">{valor}</p></div>;
}

function Ingresos({
  etiqueta,
  valor,
  efectivo,
  qr,
  descripcion,
  total = false,
}: {
  etiqueta: string;
  valor: number;
  efectivo?: number;
  qr?: number;
  descripcion: string;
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
          {etiqueta}
        </div>
        <p className={`mt-2 text-2xl font-black ${total ? 'text-emerald-300' : 'text-white'}`}>{formatearImporte(valor)}</p>
        {efectivo !== undefined && qr !== undefined && (
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className="inline-flex items-center rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-emerald-300">
              <span className="font-sans text-[10px] uppercase text-emerald-400/80 mr-1">Ef:</span> {formatearImporte(efectivo)}
            </span>
            <span className="inline-flex items-center rounded-lg border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 font-mono text-sky-300">
              <span className="font-sans text-[10px] uppercase text-sky-400/80 mr-1">QR:</span> {formatearImporte(qr)}
            </span>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-500">{descripcion}</p>
    </div>
  );
}
