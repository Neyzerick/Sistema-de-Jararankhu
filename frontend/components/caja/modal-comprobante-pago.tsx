import { AlertTriangle, Banknote, Clock3, Coffee, Printer, QrCode, Receipt, Users, X } from 'lucide-react';
import { formatearHoraBolivia } from '@/lib/hora-estadia';
import { obtenerEtiquetaGrupoPago, esPagoVentaExterna } from './formato-hora';
import type { PagoTurno } from './tipos-cobro';

const fechaHoraBolivia = new Intl.DateTimeFormat('es-BO', {
  timeZone: 'America/La_Paz',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const formatearMinutos = (minutos?: number | null): string => {
  if (!minutos || minutos <= 0) return '0 min';
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h > 0 && m > 0) return `${minutos} min (${h}h ${m}m)`;
  if (h > 0) return `${minutos} min (${h}h)`;
  return `${minutos} min`;
};

interface PropiedadesModalComprobantePago {
  pago: PagoTurno;
  alCerrar: () => void;
}

export function ModalComprobantePago({
  pago,
  alCerrar,
}: PropiedadesModalComprobantePago) {
  const nombreCajero = pago.user?.firstName || pago.user?.username || 'Cajero';
  const identificadorGrupo = obtenerEtiquetaGrupoPago(pago);
  const ventaExterna = esPagoVentaExterna(pago);
  const cantidadPersonas = pago.peopleCount || (pago.details ? pago.details.filter(d => d.type === 'ESTADIA').length : 1);
  const horaInicial = formatearHoraBolivia(pago.stay?.startTime || pago.startTime);
  const horaFinal = formatearHoraBolivia(pago.endTime || pago.createdAt);
  const totalMinutos = pago.totalMinutes || (pago.details ? Math.max(0, ...pago.details.map(d => d.totalMinutes || 0)) : 0);

  const detallesEstadia = (pago.details || []).filter(d => d.type === 'ESTADIA');
  const detallesProducto = (pago.details || []).filter(d => d.type === 'PRODUCTO');
  const otrosDetalles = (pago.details || []).filter(d => d.type === 'OTRO');
  const tieneDetallesEstructurados = (pago.details && pago.details.length > 0);

  const parteEnEfectivo = pago.amountCash !== null && pago.amountCash !== undefined
    ? Number(pago.amountCash)
    : (pago.method === 'EFECTIVO' ? Number(pago.amount) : 0);
  const parteEnQr = pago.amountQr !== null && pago.amountQr !== undefined
    ? Number(pago.amountQr)
    : (pago.method === 'QR' ? Number(pago.amount) : 0);

  const subtotalEstadia = detallesEstadia.reduce((suma, d) => suma + Number(d.subtotal), 0);
  const subtotalProducto = detallesProducto.reduce((suma, d) => suma + Number(d.subtotal), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/85 backdrop-blur-md p-4 animate-fade-in">
      <div className="w-full max-w-md rounded-[1.8rem] border border-white/10 bg-[#121a2e] text-slate-100 shadow-[0_25px_80px_rgba(0,0,0,.7)] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Cabecera del Modal */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0b1220]/90 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#34d399]/30 to-[#058148]/30 border border-[#34d399]/40 text-[#34d399]">
              <Receipt className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-white">
                Comprobante de Pago
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={alCerrar}
            className="rounded-xl bg-white/5 p-1.5 text-white/70 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Contenido tipo Ticket Presentable */}
        <div className="p-6 space-y-4 overflow-y-auto font-sans text-xs flex-1">
          {/* Banner de Marca */}
          <div className="text-center rounded-2xl border border-white/8 bg-[#0b1220]/70 p-4 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0387C0] via-[#7c5cff] to-[#34d399]" />
            <h4 className="text-base font-black tracking-widest text-white uppercase font-sans">
              Jararankhu Anticafé
            </h4>

            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-0.5 text-[10.5px] font-mono text-slate-300">
              <Clock3 className="h-3 w-3 text-[#34d399]" />
              <span>Emisión: {fechaHoraBolivia.format(new Date(pago.createdAt))}</span>
            </div>
          </div>

          {/* Tarjeta de Datos del Grupo y Atendido por */}
          <div className="rounded-2xl border border-white/8 bg-[#0b1220]/50 p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-white/6 pb-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Información del Grupo
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#38bdf8]">
                <Users className="h-3.5 w-3.5" />
                {cantidadPersonas} {cantidadPersonas === 1 ? 'persona' : 'personas'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="block text-[10px] text-slate-400 uppercase">{ventaExterna ? 'Venta externa' : 'Grupo / Cliente'}</span>
                <strong className="text-white font-black truncate block">{identificadorGrupo}</strong>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 uppercase">Atendido por</span>
                <strong className="text-slate-200 font-bold truncate block">{nombreCajero}</strong>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 uppercase">{ventaExterna ? 'Confirmación / Cobro' : 'Inicio del grupo / Cobro'}</span>
                <strong className="text-white font-mono text-[11px]">
                  {horaInicial} → {horaFinal}
                </strong>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 uppercase">{ventaExterna ? 'Tiempo hasta el cobro' : 'Permanencia total'}</span>
                <strong className="text-[#a78bfa] font-mono text-[11px]">
                  {totalMinutos > 0 ? `${totalMinutos} min (${formatearMinutos(totalMinutos)})` : '--'}
                </strong>
              </div>
            </div>
          </div>

          {/* Bloque Exclusivo: Monto Modificado Manualmente (solo si aplica) */}
          {(pago.isAmountModified || pago.modificationReason) && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2 animate-fade-in">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  Monto Total Modificado
                </span>
                {pago.originalAmount !== null && pago.originalAmount !== undefined && (
                  <span className="font-mono text-[11px] text-slate-400">
                    Original: <strong className="text-white">Bs {Number(pago.originalAmount).toFixed(2)}</strong>
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between text-xs pt-1.5 border-t border-amber-500/20">
                <span className="text-slate-300">Justificación autorizada:</span>
                <span className="rounded-lg bg-amber-400/20 border border-amber-400/40 px-2.5 py-0.5 text-xs font-black text-amber-200">
                  {pago.modificationReason || 'Modificado manualmente'}
                </span>
              </div>
            </div>
          )}

          {/* Desglose Detallado */}
          <div className="space-y-3">
            {tieneDetallesEstructurados ? (
              <>
                {/* Sección Estadías */}
                {detallesEstadia.length > 0 && (
                  <div className="rounded-2xl border border-[#7c5cff]/20 bg-[#7c5cff]/5 p-3.5 space-y-2">
                    <div className="flex items-center justify-between border-b border-[#7c5cff]/15 pb-1.5">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-[#c4b5fd] flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-[#818cf8]" />
                        Estadía de Integrantes ({detallesEstadia.length})
                      </span>
                      <span className="font-mono font-bold text-[#34d399] text-xs">
                        Bs {subtotalEstadia.toFixed(2)}
                      </span>
                    </div>
                    <div className="space-y-1.5 divide-y divide-white/4">
                      {detallesEstadia.map((d) => (
                        <div key={d.id} className="pt-1.5 first:pt-0 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-semibold text-white">{d.description}</span>

                          </div>
                          <span className="font-mono font-bold text-white">
                            Bs {Number(d.subtotal).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Sección Consumos */}
                {detallesProducto.length > 0 && (
                  <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-3.5 space-y-2">
                    <div className="flex items-center justify-between border-b border-amber-500/15 pb-1.5">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                        <Coffee className="h-3.5 w-3.5 text-amber-400" />
                        Consumos de Cafetería ({detallesProducto.length})
                      </span>
                      <span className="font-mono font-bold text-amber-300 text-xs">
                        Bs {subtotalProducto.toFixed(2)}
                      </span>
                    </div>
                    <div className="space-y-1.5 divide-y divide-white/4">
                      {detallesProducto.map((d) => (
                        <div key={d.id} className="pt-1.5 first:pt-0 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-semibold text-white">
                              {d.quantity > 1 ? `${d.quantity}x ` : ''}{d.description}
                            </span>

                          </div>
                          <span className="font-mono font-bold text-amber-300">
                            Bs {Number(d.subtotal).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Otros detalles */}
                {otrosDetalles.length > 0 && (
                  <div className="rounded-2xl border border-white/8 bg-[#0b1220]/40 p-3 space-y-1.5">
                    {otrosDetalles.map((d) => (
                      <div key={d.id} className="flex items-center justify-between text-xs">
                        <span className="text-slate-200">{d.description}</span>
                        <span className="font-mono font-bold text-white">Bs {Number(d.subtotal).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-white/8 bg-[#0b1220]/40 p-3.5 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">{ventaExterna ? 'Venta externa' : 'Estadía'} · {identificadorGrupo}</span>
                  <span className="font-mono font-bold text-[#34d399]">Bs {Number(pago.amount).toFixed(2)}</span>
                </div>
                {pago.notes && (
                  <p className="text-[10.5px] text-slate-400 italic pt-1 border-t border-white/6">{pago.notes}</p>
                )}
              </div>
            )}
          </div>

          {/* Métodos de Pago */}
          <div className="rounded-2xl border border-white/8 bg-[#0b1220]/60 p-3.5 space-y-2">
            <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
              Método de Pago Liquidado
            </span>

            <div className="space-y-1.5 text-xs">
              {parteEnEfectivo > 0 && (
                <div className="flex items-center justify-between text-slate-200">
                  <span className="flex items-center gap-1.5">
                    <Banknote className="h-3.5 w-3.5 text-[#34d399]" />
                    Efectivo:
                  </span>
                  <strong className="font-mono text-white">Bs {parteEnEfectivo.toFixed(2)}</strong>
                </div>
              )}
              {parteEnQr > 0 && (
                <div className="flex items-center justify-between text-slate-200">
                  <span className="flex items-center gap-1.5">
                    <QrCode className="h-3.5 w-3.5 text-[#818cf8]" />
                    Transferencia QR:
                  </span>
                  <strong className="font-mono text-[#a78bfa]">Bs {parteEnQr.toFixed(2)}</strong>
                </div>
              )}
              {parteEnEfectivo === 0 && parteEnQr === 0 && (
                <div className="flex items-center justify-between text-slate-200">
                  <span>{pago.method}:</span>
                  <strong className="font-mono text-white">Bs {Number(pago.amount).toFixed(2)}</strong>
                </div>
              )}
              {pago.change !== null && pago.change !== undefined && Number(pago.change) > 0 && (
                <div className="flex items-center justify-between text-slate-400 text-[11px] pt-1 border-t border-white/6">
                  <span>Cambio entregado:</span>
                  <span className="font-mono font-bold text-slate-300">Bs {Number(pago.change).toFixed(2)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Gran Total */}
          <div className="rounded-2xl border border-[#34d399]/40 bg-gradient-to-r from-[#058148]/20 via-[#34d399]/15 to-[#0387C0]/20 p-4 flex items-center justify-between">
            <div>
              <span className="block text-[10px] font-black uppercase tracking-wider text-[#34d399]">
                Total Pagado
              </span>
              <span className="text-[11px] text-slate-300">
                Cuenta completamente liquidada
              </span>
            </div>
            <span className="text-2xl font-black text-[#34d399] font-mono">
              Bs {Number(pago.amount).toFixed(2)}
            </span>
          </div>

        </div>

        {/* Botones de Acción */}
        <div className="flex items-center gap-3 border-t border-white/10 bg-[#0b1220]/90 p-4">
          <button
            type="button"
            onClick={alCerrar}
            className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/10"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0387C0] via-[#7c5cff] to-[#34d399] py-2.5 text-xs font-black text-white shadow-lg transition hover:brightness-110 active:scale-95"
          >
            <Printer className="h-4 w-4" />
            Imprimir Ticket
          </button>
        </div>
      </div>
    </div>
  );
}
