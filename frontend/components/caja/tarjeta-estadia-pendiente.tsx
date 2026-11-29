import { useState } from 'react';
import { Banknote, CheckCircle2, Clock3, UserRound, Users, CheckSquare, Check, Pause, Trash2, Tv } from 'lucide-react';
import { calcularTarifaPorMinutos, type Tarifario } from '@/lib/tarifas-estadia';
import { obtenerEtiquetaGrupo } from '@/lib/hora-estadia';
import { obtenerMensajeError } from '@/lib/errores';
import type { EstadiaPendiente } from './modal-cobro';

interface PropiedadesTarjetaEstadiaPendiente {
  estadia: EstadiaPendiente;
  horaActual: number;
  tarifarioActivo: Tarifario | null;
  seleccionParaEstadia: string[];
  alternarIntegrante: (idEstadia: string, idIntegrante: string) => void;
  seleccionarIntegrantesImpagos: (estadia: EstadiaPendiente) => void;
  cobrarSeleccion: (estadia: EstadiaPendiente) => void;
  alAnadirTv: (idEstadia: string) => Promise<void>;
  esAdministrador?: boolean;
  alEliminarEstadia?: (estadia: EstadiaPendiente) => void;
}

export function TarjetaEstadiaPendiente({
  estadia,
  horaActual,
  tarifarioActivo,
  seleccionParaEstadia,
  alternarIntegrante,
  seleccionarIntegrantesImpagos,
  cobrarSeleccion,
  alAnadirTv,
  esAdministrador = false,
  alEliminarEstadia,
}: PropiedadesTarjetaEstadiaPendiente) {
  const [anadiendoTv, establecerAnadiendoTv] = useState(false);
  const [errorTv, establecerErrorTv] = useState<string | null>(null);

  const anadirTv = async () => {
    establecerAnadiendoTv(true);
    establecerErrorTv(null);
    try {
      await alAnadirTv(estadia.id);
    } catch (error) {
      establecerErrorTv(obtenerMensajeError(error, 'No se pudo añadir la TV'));
    } finally {
      establecerAnadiendoTv(false);
    }
  };

  const formatearCronometro = (
    textoHoraInicial?: string | null,
    textoHoraFinal?: string | null,
    estado?: string | null,
    totalMinutos?: number | null,
  ) => {
    if (!textoHoraInicial) return '00:00:00';
    const inicio = new Date(textoHoraInicial).getTime();
    if (isNaN(inicio)) return '00:00:00';

    let fin = horaActual;
    if (estado === 'FINALIZADO' || estado === 'FINALIZADA') {
      if (textoHoraFinal) {
        const finConvertido = new Date(textoHoraFinal).getTime();
        if (!isNaN(finConvertido)) fin = finConvertido;
      } else if (totalMinutos && totalMinutos > 0) {
        fin = inicio + totalMinutos * 60000;
      }
    }

    const diferenciaSegundos = Math.max(0, Math.floor((fin - inicio) / 1000));
    const h = Math.floor(diferenciaSegundos / 3600);
    const m = Math.floor((diferenciaSegundos % 3600) / 60);
    const s = diferenciaSegundos % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const cantidadFinalizados = estadia.finalizedUnpaidCount || 0;
  const cantidadActivos = estadia.activeMembersCount || 0;
  const cantidadPagados = estadia.paidMembersCount || 0;
  const tieneIntegrantes = estadia.members && estadia.members.length > 0;
  const integrantesPendientes = (estadia.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
  const cantidadIntegrantesPendientes = integrantesPendientes.length;
  const cargoTvPendiente = estadia.pendingTvFee ?? 0;
  const tieneTv = Boolean(estadia.tvFeePaid) || cargoTvPendiente > 0;
  const mostrarBotonTv = seleccionParaEstadia.length === 0 && !tieneTv &&
    estadia.status === 'ACTIVA' && estadia.paymentStatus !== 'PAGADO';
  const puedeCobrarCargosRestantes = cantidadIntegrantesPendientes === 0 &&
    (cargoTvPendiente > 0 || estadia.additionalOrders?.some((elemento) => !elemento.isPaid));
  const esperandoSeleccion = seleccionParaEstadia.length === 0 && !puedeCobrarCargosRestantes;
  const todosLosPendientesSeleccionados =
    cantidadIntegrantesPendientes > 0 &&
    integrantesPendientes.every((m) => seleccionParaEstadia.includes(m.id)) &&
    seleccionParaEstadia.length >= cantidadIntegrantesPendientes;

  return (
    <div
      className={`jar-enter flex flex-col justify-between overflow-hidden rounded-[1.6rem] border bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)] transition ${seleccionParaEstadia.length > 0
        ? 'border-[#7c5cff]/70 shadow-[0_20px_50px_rgba(124,92,255,.2)] ring-1 ring-[#7c5cff]/30'
        : 'border-white/8'
        }`}
    >
      {/* Cabecera del Grupo */}
      <div className="border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
        {/* Identificador del grupo */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#7c5cff]/30 bg-[#7c5cff]/15">
              <Clock3 className="h-4.5 w-4.5 text-[#a78bfa]" />
            </span>

            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">
                Ingreso
              </p>
              <h5 className="truncate text-2xl font-black leading-none text-white">
                {obtenerEtiquetaGrupo(estadia)}
              </h5>
            </div>
          </div>

          <span className="shrink-0 whitespace-nowrap rounded-full border border-white/10 bg-[#111a2e] px-2.5 py-1 text-[11px] leading-4 font-bold text-slate-300">
            {estadia.peopleCount} pers.
          </span>
        </div>

        {/* Cronómetro centrado */}
        <div className="mt-4 border-t border-white/8 pt-3">
          <p className="text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
            Tiempo transcurrido
          </p>

          <div className="mt-1 flex items-center justify-center gap-2.5">
            <span className="inline-block font-mono text-[clamp(1.55rem,7vw,2.25rem)] leading-none tabular-nums tracking-tighter scale-y-90 origin-left text-slate-100">

              {formatearCronometro(estadia.startTime, estadia.endTime, estadia.status, estadia.totalMinutes)}
            </span>
          </div>
        </div>

        {/* Badges de estado */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {tieneTv && (
            <span role="status" className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-400/10 px-2 py-1 text-[11px] font-medium text-amber-200">
              <Tv size={12} aria-hidden="true" />
              TV
            </span>
          )}
          {[
            {
              count: cantidadActivos, label: "En sala", Icon: Users, className: 'border-violet-400/35 bg-violet-400/10 text-violet-300',
              iconClassName: 'text-violet-300'
            },
            {
              count: cantidadFinalizados, label: "Detenidos", Icon: Pause, className: 'border-cyan-400/35 bg-cyan-400/10 text-cyan-300',
              iconClassName: 'text-cyan-300'
            },
            {
              count: cantidadPagados, label: "Pagados", Icon: Check, className: 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300',
              iconClassName: 'text-emerald-300'
            },
            {
              count: seleccionParaEstadia.length, label: "Seleccionados", Icon: CheckSquare, className: 'border-sky-400/35 bg-sky-400/10 text-sky-300',
              iconClassName: 'text-sky-300'
            },
          ]
            .filter(({ count: cantidad }) => cantidad > 0)
            .map(({ count: cantidad, label: etiqueta, Icon: IconoComponente, className: claseCss, iconClassName: claseIcono }) => (
              <span
                key={etiqueta}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${claseCss}`}
              >
                <IconoComponente size={12} className={claseIcono} />
                {cantidad} {etiqueta}
              </span>
            ))}
        </div>
      </div>

      {/* Cuerpo de la Tarjeta */}
      <div className="p-5 space-y-4">
        {/* Integrantes del Grupo */}
        {tieneIntegrantes ? (
          <div className="space-y-2 rounded-2xl border border-white/8 bg-[#0b1220]/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                Integrantes ({estadia.members?.length}):
              </span>
              {cantidadIntegrantesPendientes > 0 && (
                <button
                  type="button"
                  onClick={() => seleccionarIntegrantesImpagos(estadia)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-bold transition ${todosLosPendientesSeleccionados
                    ? 'border-violet-400/40 bg-violet-500/15 text-violet-300 hover:bg-violet-500/25'
                    : 'border-sky-400/30 bg-sky-400/10 text-sky-300 hover:border-sky-400/50 hover:bg-sky-400/15'
                    }`}
                >
                  {todosLosPendientesSeleccionados ? 'Deseleccionar todos' : 'Seleccionar todos'}
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {estadia.members?.map((integrante, indice) => {
                const esPagado = integrante.paymentStatus === 'PAGADO';
                const esSeleccionado = seleccionParaEstadia.includes(integrante.id);
                const minutosIntegrante =
                  integrante.status === 'FINALIZADO' && integrante.totalMinutes
                    ? integrante.totalMinutes
                    : Math.max(1, Math.ceil((horaActual - new Date(integrante.startTime).getTime()) / 60000));
                const precioIntegrante = calcularTarifaPorMinutos(minutosIntegrante, tarifarioActivo);

                return (
                  <div
                    key={integrante.id}
                    role={esPagado ? undefined : 'button'}
                    tabIndex={esPagado ? undefined : 0}
                    aria-pressed={esPagado ? undefined : esSeleccionado}
                    aria-label={
                      esPagado
                        ? `Integrante ${indice + 1} ya pagado`
                        : `${esSeleccionado ? 'Deseleccionar' : 'Seleccionar'} integrante ${indice + 1} para cobrar`
                    }
                    onClick={() => {
                      if (!esPagado) {
                        alternarIntegrante(estadia.id, integrante.id);
                      }
                    }}
                    onKeyDown={(evento) => {
                      if (!esPagado && (evento.key === 'Enter' || evento.key === ' ')) {
                        evento.preventDefault();
                        alternarIntegrante(estadia.id, integrante.id);
                      }
                    }}
                    className={`relative overflow-hidden rounded-2xl border px-3 py-3 text-xs transition select-none ${esPagado
                      ? 'border-emerald-400/35 bg-emerald-400/10 text-white cursor-default'
                      : esSeleccionado
                        ? 'border-violet-400/70 bg-violet-500/10 text-white shadow-[0_0_18px_rgba(124,92,255,0.16)] cursor-pointer'
                        : 'border-white/10 bg-[#111a2e]/60 text-slate-300 hover:border-violet-400/40 hover:bg-violet-500/5 cursor-pointer'
                      }`}
                  >
                    <span
                      className={`absolute inset-y-0 left-0 w-1 ${esPagado
                        ? 'bg-emerald-400'
                        : esSeleccionado
                          ? 'bg-violet-400'
                          : integrante.status === 'FINALIZADO'
                            ? 'bg-cyan-400'
                            : 'bg-transparent'
                        }`}
                    />

                    <div className="flex items-center justify-between gap-3 pl-1">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${esPagado
                          ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                          : integrante.status === 'FINALIZADO'
                            ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300'
                            : esSeleccionado
                              ? 'border-violet-400/40 bg-violet-400/15 text-violet-300'
                              : 'border-white/10 bg-white/5 text-slate-400'
                          }`}
                      >
                        <UserRound className="h-5 w-5" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-white">Integrante {indice + 1}</p>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                          {esPagado ? (
                            <span className="font-semibold text-emerald-300">
                              Pagado - {integrante.totalMinutes || 1} min
                            </span>
                          ) : integrante.status === 'FINALIZADO' ? (
                            <span className="font-semibold text-cyan-300">
                              Detenido - {formatearCronometro(integrante.startTime, integrante.endTime, integrante.status, integrante.totalMinutes)}
                            </span>
                          ) : (
                            <span className="font-semibold text-violet-300">
                              En sala - {formatearCronometro(integrante.startTime, integrante.endTime, integrante.status)}
                            </span>
                          )}

                          {integrante.yapaPending?.filter(({ availableAt: instanteDisponible }) => Date.parse(instanteDisponible) <= horaActual).map(({ ordinal }) => (
                            <span
                              key={ordinal}
                              className="rounded-full border border-[#FDD263]/30 bg-[#FDD263]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#fcd34d] font-sans"
                              title="Yapita pendiente de entregar"
                            >
                              {ordinal === 1 ? '1ra' : ordinal === 2 ? '2da' : `${ordinal}.ª`} Yapa
                            </span>
                          ))}
                        </div>
                      </div>

                      <span className="shrink-0 text-sm font-black text-white">Bs {precioIntegrante}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Caso legacy */
          <div className="rounded-xl border border-white/8 bg-[#0b1220]/60 p-3 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-400">Permanencia Grupo:</span>
              <span className="font-black text-white text-sm">
                {estadia.totalMinutes || 0} min
              </span>
            </div>
          </div>
        )}

        {/* ── BOTÓN DE COBRO UNIFICADO Y ACCIONES DE ADMIN ── */}
        <div className="pt-2 border-t border-white/8">
          {cantidadIntegrantesPendientes === 0 && !puedeCobrarCargosRestantes ? (
            <div className="flex h-10 items-center justify-center gap-2 rounded-xl border border-[#34d399]/30 bg-[#34d399]/10 px-3 text-xs font-black text-[#6ee7b7]">
              <CheckCircle2 className="h-4 w-4 text-[#34d399]" />
              <span>Grupo Totalmente Saldado</span>
            </div>
          ) : (
            <div className="flex h-10 items-stretch gap-2">
              {mostrarBotonTv && (
                <button
                  type="button"
                  onClick={anadirTv}
                  disabled={anadiendoTv}
                  aria-busy={anadiendoTv}
                  aria-label="Añadir TV"
                  className="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#715a3a] bg-[#1A1300] px-2.5 text-xs font-black text-white transition enabled:hover:border-[#8e734e] enabled:hover:bg-[#322405] enabled:active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59a56] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Tv className="size-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap"> +</span>
                </button>
              )}
              <button
                type="button"
                disabled={anadiendoTv || esperandoSeleccion}
                onClick={() => cobrarSeleccion(estadia)}
                className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0387C0] via-[#7c5cff] to-[#34d399] px-2 text-center text-[11px] leading-4 font-black text-white shadow-md transition hover:brightness-110 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer sm:px-3"
              >
                <Banknote className="h-4 w-4 shrink-0 text-[#34d399]" aria-hidden="true" />
                <span className="truncate">
                  {puedeCobrarCargosRestantes
                    ? 'Cobrar cargos pendientes'
                    : esperandoSeleccion
                      ? 'Seleccionar integrantes'
                      : `Cobrar (${seleccionParaEstadia.length} ${seleccionParaEstadia.length === 1 ? 'integrante' : 'integrantes'})`}
                </span>
              </button>

              {esAdministrador && (
                <button
                  type="button"
                  onClick={() => alEliminarEstadia?.(estadia)}
                  title="Eliminar estadía (Solo Administrador)"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/20 hover:border-rose-500/50 hover:text-white shrink-0 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4 text-rose-400" />
                  <span className={mostrarBotonTv ? 'sr-only' : 'hidden sm:inline'}>Eliminar estadía</span>
                </button>
              )}
            </div>
          )}
          {errorTv && <p role="alert" className="mt-2 text-xs text-rose-300">{errorTv}</p>}
        </div>
      </div>
    </div>
  );
}
