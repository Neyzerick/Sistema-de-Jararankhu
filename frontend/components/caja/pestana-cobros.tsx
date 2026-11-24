import { AlertTriangle, CalendarDays, Clock3, Pencil, Receipt, Search, User, Users, X } from 'lucide-react';
import { formatearHoraBolivia } from '@/lib/hora-estadia';
import { obtenerEtiquetaGrupoPago, esPagoVentaExterna } from './formato-hora';
import type { PagoTurno } from './tipos-cobro';

interface PropiedadesPestanaCobros {
  esAdministrador: boolean;
  busquedaDePagos: string;
  establecerBusquedaDePagos: (valor: string) => void;
  fechaConsultaPagos: string;
  establecerFechaConsultaPagos: (valor: string) => void;
  turnoConsultaPagos: 'TODOS' | 'MANANA' | 'TARDE';
  establecerTurnoConsultaPagos: (valor: 'TODOS' | 'MANANA' | 'TARDE') => void;
  cargandoHistorialPagos: boolean;
  cobrosFiltrados: PagoTurno[];
  cobrosVisibles: PagoTurno[];
  correccionMedioPermitida: (pago: PagoTurno) => boolean;
  alVerComprobante: (pago: PagoTurno) => void;
  alCorregir: (pago: PagoTurno) => void;
}

export function PestanaCobros({
  esAdministrador,
  busquedaDePagos,
  establecerBusquedaDePagos,
  fechaConsultaPagos,
  establecerFechaConsultaPagos,
  turnoConsultaPagos,
  establecerTurnoConsultaPagos,
  cargandoHistorialPagos,
  cobrosFiltrados,
  cobrosVisibles,
  correccionMedioPermitida,
  alVerComprobante,
  alCorregir,
}: PropiedadesPestanaCobros) {
  return (
    <div className="overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
      {/* Header de la pestaña */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#34d399]" />
            {esAdministrador ? 'Historial y Desglose de Cobros' : 'Historial y Desglose de Cobros del Turno'}
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {esAdministrador
              ? 'Consulta cobros por fecha y turno. El historial solo está disponible para Administración.'
              : 'Registro detallado de los cobros realizados durante tu turno actual.'}
          </p>
        </div>

        {cobrosVisibles.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl border border-white/10 bg-[#0b1220] px-3 py-1.5 text-xs font-bold text-slate-300">
              Total Cobrado: <strong className="text-[#34d399] font-mono">Bs {cobrosVisibles.reduce((suma, pago) => suma + Number(pago.amount), 0).toFixed(2)}</strong>
            </span>
            <span className="rounded-xl border border-[#7c5cff]/30 bg-[#7c5cff]/15 px-2.5 py-1.5 text-xs font-bold text-[#c4b5fd]">
              {cobrosVisibles.length} {cobrosVisibles.length === 1 ? 'cobro registrado' : 'cobros registrados'}
            </span>
          </div>
        )}
      </div>

      {esAdministrador ? (
        <div className="flex flex-col gap-2 border-b border-white/8 bg-[#0b1220]/35 p-3 sm:flex-row sm:items-center sm:px-5">
          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
            Fecha
            <input
              type="date"
              value={fechaConsultaPagos}
              onChange={(e) => establecerFechaConsultaPagos(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#09101c] px-2 py-1.5 text-xs text-white outline-none focus:border-[#7c5cff]"
            />
          </label>
          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
            Turno
            <select
              value={turnoConsultaPagos}
              onChange={(e) => establecerTurnoConsultaPagos(e.target.value as 'TODOS' | 'MANANA' | 'TARDE')}
              className="rounded-lg border border-white/10 bg-[#09101c] px-2 py-1.5 text-xs text-white outline-none focus:border-[#7c5cff]"
            >
              <option value="TODOS">Todos</option>
              <option value="MANANA">Mañana</option>
              <option value="TARDE">Tarde</option>
            </select>
          </label>
          {(fechaConsultaPagos || turnoConsultaPagos !== 'TODOS') && (
            <button
              type="button"
              onClick={() => { establecerFechaConsultaPagos(''); establecerTurnoConsultaPagos('TODOS'); }}
              className="self-start rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-400 transition hover:bg-white/5 hover:text-white sm:self-auto"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 border-b border-white/8 bg-[#0b1220]/35 px-5 py-2.5">
          <span className="rounded-lg border border-sky-400/25 bg-sky-400/10 px-2.5 py-1 text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
            <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" /> Cobros del día de hoy (solo lectura del día)
          </span>
        </div>
      )}

      {cargandoHistorialPagos ? (
        <div className="py-12 text-center text-xs text-slate-400">Cargando cobros…</div>
      ) : cobrosVisibles.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          {esAdministrador ? 'No hay cobros para los filtros seleccionados.' : 'Aún no se han registrado cobros en este turno.'}
        </div>
      ) : (
        <>
          {/* Buscador de cobros por hora / identificador / recibo */}
          <div className="border-b border-white/8 bg-[#0b1220]/40 p-3 sm:px-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busquedaDePagos}
                onChange={(e) => establecerBusquedaDePagos(e.target.value)}
                placeholder="Filtrar cobro por hora (ej. 14:30), recibo o notas..."
                className="w-full rounded-xl border border-white/10 bg-[#09101c] py-2 pl-9 pr-8 text-xs text-white placeholder-slate-500 font-medium focus:border-[#7c5cff] focus:outline-none focus:ring-1 focus:ring-[#7c5cff] transition"
              />
              {busquedaDePagos && (
                <button
                  type="button"
                  onClick={() => establecerBusquedaDePagos('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Mostrando {cobrosFiltrados.length} de {cobrosVisibles.length} cobros
            </span>
          </div>

          {cobrosFiltrados.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 space-y-2">
              <p>No se encontraron cobros que coincidan con &ldquo;{busquedaDePagos}&rdquo;.</p>
              <button
                type="button"
                onClick={() => establecerBusquedaDePagos('')}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition"
              >
                Limpiar filtro
              </button>
            </div>
          ) : (
            <>
              {/* Vista Móvil: Tarjetas */}
              <div className="divide-y divide-white/6 md:hidden">
                {cobrosFiltrados.map((p) => {
                  const nombreCajero = p.user?.firstName || p.user?.username || 'Cajero';
                  const esExterna = esPagoVentaExterna(p);
                  const identificadorGrupo = obtenerEtiquetaGrupoPago(p);
                  const cantidadPersonas = esExterna ? 1 : (p.peopleCount || (p.details ? p.details.filter((d) => d.type === 'ESTADIA').length : null) || 1);
                  const horaFinal = formatearHoraBolivia(p.endTime || p.createdAt);
                  let totalMinutos = p.totalMinutes || (p.details ? Math.max(0, ...p.details.map((d) => d.totalMinutes || 0)) : 0) || 0;
                  if (esExterna && totalMinutos === 0 && p.startTime) {
                    try {
                      const inicioMs = new Date(p.startTime).getTime();
                      const finMs = new Date(p.endTime || p.createdAt).getTime();
                      totalMinutos = Math.max(1, Math.round((finMs - inicioMs) / 60000));
                    } catch { }
                  }

                  return (
                    <div key={p.id} className="p-4 space-y-3">
                      {/* Cabecera Móvil */}
                      <div className="flex items-start justify-between gap-2">
                        <div>

                          <h4 className="mt-0.5 text-sm font-black text-white flex items-center gap-1.5">
                            <Clock3 className="h-3.5 w-3.5 text-[#38bdf8]" />
                            {identificadorGrupo}
                            {esExterna && (
                              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
                                Venta Externa
                              </span>
                            )}
                          </h4>
                          <p className="text-[11px] text-slate-400">
                            Cajero: <strong className="text-slate-300">{nombreCajero}</strong>
                          </p>
                        </div>

                        <div className="text-right">
                          <span className="block text-base font-black text-[#34d399] font-mono">
                            Bs {Number(p.amount).toFixed(2)}
                          </span>
                          {p.isAmountModified && p.modificationReason && (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                              <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                              {p.modificationReason}
                            </span>
                          )}
                          <span
                            className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${p.method === 'QR'
                              ? 'border border-[#818cf8]/30 bg-[#7c5cff]/15 text-[#a78bfa]'
                              : p.method === 'MIXTO'
                                ? 'border border-amber-500/30 bg-amber-500/15 text-amber-300'
                                : 'border border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                              }`}
                          >
                            {p.method}
                          </span>
                        </div>
                      </div>

                      {/* Métricas rápidas */}
                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/6 bg-[#0b1220]/60 p-2.5 text-center text-[11px]">
                        <div>
                          <span className="block text-[10px] text-slate-500 uppercase">Personas</span>
                          <strong className="text-white font-bold">{cantidadPersonas} pers.</strong>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-500 uppercase">Hora Salida</span>
                          <strong className="text-[#38bdf8] font-mono">{horaFinal}</strong>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-500 uppercase">Permanencia</span>
                          <strong className="text-[#a78bfa] font-mono">{totalMinutos > 0 ? `${totalMinutos} min` : '--'}</strong>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => alVerComprobante(p)}
                          className="flex items-center justify-center gap-2 rounded-xl border border-[#34d399]/30 bg-[#34d399]/10 py-2.5 text-xs font-black text-[#6ee7b7] transition hover:bg-[#34d399]/20"
                          title="Ver Comprobante / Ticket"
                        >
                          <Receipt className="h-4 w-4" />
                          Ver Ticket / Comprobante
                        </button>
                        {correccionMedioPermitida(p) && (
                          <button
                            type="button"
                            onClick={() => alCorregir(p)}
                            className="flex items-center justify-center gap-2 rounded-xl border border-[#38bdf8]/30 bg-[#38bdf8]/10 py-2.5 text-xs font-black text-[#7dd3fc] transition hover:bg-[#38bdf8]/20"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Corregir cobro
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Vista Desktop: Tabla */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/8 bg-[#0b1220]/80 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3.5">Grupo</th>
                      <th className="px-4 py-3.5">Cajero</th>
                      <th className="px-4 py-3.5 text-center">Personas</th>
                      <th className="px-4 py-3.5 text-center">Hora Final</th>
                      <th className="px-4 py-3.5 text-center">Permanencia</th>
                      <th className="px-4 py-3.5 text-center">Método</th>
                      <th className="px-4 py-3.5 text-right">Monto Total</th>
                      <th className="px-4 py-3.5 text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {cobrosFiltrados.map((p) => {
                      const nombreCajero = p.user?.username || p.user?.firstName || 'Cajero';
                      const esExterna = esPagoVentaExterna(p);
                      const identificadorGrupo = obtenerEtiquetaGrupoPago(p);
                      const cantidadPersonas = esExterna ? 1 : (p.peopleCount || (p.details ? p.details.filter((d) => d.type === 'ESTADIA').length : null) || 1);
                      const horaFinal = formatearHoraBolivia(p.endTime || p.createdAt);
                      let totalMinutos = p.totalMinutes || (p.details ? Math.max(0, ...p.details.map((d) => d.totalMinutes || 0)) : 0) || 0;
                      if (esExterna && totalMinutos === 0 && p.startTime) {
                        try {
                          const inicioMs = new Date(p.startTime).getTime();
                          const finMs = new Date(p.endTime || p.createdAt).getTime();
                          totalMinutos = Math.max(1, Math.round((finMs - inicioMs) / 60000));
                        } catch { }
                      }
                      const parteEnEfectivo = p.amountCash !== null && p.amountCash !== undefined ? Number(p.amountCash) : (p.method === 'EFECTIVO' ? Number(p.amount) : 0);
                      const parteEnQr = p.amountQr !== null && p.amountQr !== undefined ? Number(p.amountQr) : (p.method === 'QR' ? Number(p.amount) : 0);

                      return (
                        <tr key={p.id} className="transition hover:bg-white/4">
                          {/* Grupo / Inicio */}
                          <td className="px-4 py-3.5">
                            <span className="block font-black text-white text-xs truncate max-w-[150px] flex items-center gap-1.5">
                              <Clock3 className="h-3.5 w-3.5 text-[#38bdf8] shrink-0" />
                              {identificadorGrupo}
                              {esExterna && (
                                <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
                                  Externa
                                </span>
                              )}
                            </span>

                          </td>

                          {/* Cajero */}
                          <td className="px-4 py-3.5">
                            <span className="font-bold text-slate-200 flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              {nombreCajero}
                            </span>
                          </td>

                          {/* Personas */}
                          <td className="px-4 py-3.5 text-center">
                            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0b1220] px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
                              <Users className="h-3 w-3 text-[#38bdf8]" />
                              {cantidadPersonas} {cantidadPersonas === 1 ? 'persona' : 'personas'}
                            </span>
                          </td>

                          {/* Hora Final */}
                          <td className="px-4 py-3.5 text-center font-mono font-bold text-[#38bdf8]">
                            {horaFinal}
                          </td>

                          {/* Permanencia */}
                          <td className="px-4 py-3.5 text-center">
                            <span className="font-mono text-slate-300 font-bold">
                              {totalMinutos > 0 ? `${totalMinutos} min` : '--'}
                            </span>
                          </td>

                          {/* Método */}
                          <td className="px-4 py-3.5 text-center">
                            <div className="inline-flex flex-col items-center">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[9.5px] font-black uppercase ${p.method === 'QR'
                                  ? 'border border-[#818cf8]/30 bg-[#7c5cff]/15 text-[#a78bfa]'
                                  : p.method === 'MIXTO'
                                    ? 'border border-amber-500/30 bg-amber-500/15 text-amber-300'
                                    : 'border border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                                  }`}
                              >
                                {p.method}
                              </span>
                              {p.method === 'MIXTO' && (
                                <span className="text-[9.5px] font-mono text-slate-400 mt-0.5">
                                  EF: {parteEnEfectivo.toFixed(0)} · QR: {parteEnQr.toFixed(0)}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Monto Total */}
                          <td className="px-4 py-3.5 text-right font-mono">
                            <span className="block font-black text-sm text-[#34d399]">
                              Bs {Number(p.amount).toFixed(2)}
                            </span>
                            {p.isAmountModified && p.modificationReason && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-bold text-amber-300 whitespace-nowrap">
                                <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-amber-400" />
                                {p.modificationReason}
                              </span>
                            )}
                          </td>

                          {/* Acciones */}
                          <td className="px-4 py-3.5 text-center">
                            <div className="flex justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => alVerComprobante(p)}
                                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#34d399]/30 bg-[#34d399]/10 px-3 py-1.5 text-[11px] font-black text-[#6ee7b7] transition hover:bg-[#34d399]/20"
                                title="Ver Comprobante / Ticket"
                              >
                                <Receipt className="h-3.5 w-3.5" /> Ticket
                              </button>
                              {correccionMedioPermitida(p) && (
                                <button
                                  type="button"
                                  onClick={() => alCorregir(p)}
                                  className="rounded-xl border border-[#38bdf8]/30 bg-[#38bdf8]/10 p-1.5 text-[#7dd3fc] transition hover:bg-[#38bdf8]/20"
                                  title="Corregir cobro"
                                  aria-label="Corregir cobro"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
