import { Banknote, CheckCircle2, Clock3, UserRound, Users, CheckSquare, Check, Pause, Trash2, Tv } from 'lucide-react';
import { getPricingForMinutes, type PricingSchemeModel } from '@/lib/stay-pricing';
import { getGroupLabel } from '@/lib/hora-estadia';
import type { PendingStay } from './payment-modal';

interface Props {
  stay: PendingStay;
  currentTime: number;
  activePricingScheme: PricingSchemeModel | null;
  selectedForStay: string[];
  toggleMemberSelection: (stayId: string, memberId: string) => void;
  selectAllUnpaidMembers: (stay: PendingStay) => void;
  handlePaySelected: (stay: PendingStay) => void;
  isAdministrator?: boolean;
  onDeleteStay?: (stay: PendingStay) => void;
}

export function TarjetaEstadiaPendiente({
  stay,
  currentTime,
  activePricingScheme,
  selectedForStay,
  toggleMemberSelection,
  selectAllUnpaidMembers,
  handlePaySelected,
  isAdministrator = false,
  onDeleteStay,
}: Props) {
  const formatStopwatch = (
    startTimeStr?: string | null,
    endTimeStr?: string | null,
    status?: string | null,
    totalMinutes?: number | null,
  ) => {
    if (!startTimeStr) return '00:00:00';
    const start = new Date(startTimeStr).getTime();
    if (isNaN(start)) return '00:00:00';

    let end = currentTime;
    if (status === 'FINALIZADO' || status === 'FINALIZADA') {
      if (endTimeStr) {
        const parsedEnd = new Date(endTimeStr).getTime();
        if (!isNaN(parsedEnd)) end = parsedEnd;
      } else if (totalMinutes && totalMinutes > 0) {
        end = start + totalMinutes * 60000;
      }
    }

    const diffSec = Math.max(0, Math.floor((end - start) / 1000));
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const finalizedCount = stay.finalizedUnpaidCount || 0;
  const activeCount = stay.activeMembersCount || 0;
  const paidCount = stay.paidMembersCount || 0;
  const hasMembers = stay.members && stay.members.length > 0;
  const unpaidMembers = (stay.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
  const unpaidMembersCount = unpaidMembers.length;
  const pendingTvFee = stay.pendingTvFee ?? 0;
  const canPayRemainingCharges = unpaidMembersCount === 0 &&
    (pendingTvFee > 0 || stay.additionalOrders?.some((item) => !item.isPaid));
  const isAllUnpaidSelected =
    unpaidMembersCount > 0 &&
    unpaidMembers.every((m) => selectedForStay.includes(m.id)) &&
    selectedForStay.length >= unpaidMembersCount;

  return (
    <div
      className={`jar-enter flex flex-col justify-between overflow-hidden rounded-[1.6rem] border bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)] transition ${selectedForStay.length > 0
        ? 'border-[#7c5cff]/70 shadow-[0_20px_50px_rgba(124,92,255,.2)] ring-1 ring-[#7c5cff]/30'
        : 'border-white/8'
        }`}
    >
      {/* Cabecera del Grupo */}
      <div className="border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
        {/* Identificador del grupo */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#7c5cff]/30 bg-[#7c5cff]/15">
              <Clock3 className="h-4.5 w-4.5 text-[#a78bfa]" />
            </span>

            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">
                Ingreso
              </p>
              <h5 className="text-2xl font-black leading-none text-white ">
                {getGroupLabel(stay)}

              </h5>
            </div>
          </div>

          <span className="shrink-0 rounded-full border border-white/10 bg-[#111a2e] px-2.5 py-1 text-[11px] font-bold text-slate-300">
            {stay.peopleCount} pers.
          </span>
        </div>

        {/* Cronómetro centrado */}
        <div className="mt-4 border-t border-white/8 pt-3">
          <p className="text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
            Tiempo transcurrido
          </p>

          <div className="mt-1 flex items-center justify-center gap-2.5">
            <span className="inline-block font-mono text-[clamp(1.55rem,7vw,2.25rem)] leading-none tabular-nums tracking-tighter scale-y-90 origin-left text-slate-100">

              {formatStopwatch(stay.startTime, stay.endTime, stay.status, stay.totalMinutes)}
            </span>
          </div>
        </div>

        {/* Badges de estado */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {pendingTvFee > 0 && (
            <div className="flex w-fit items-center gap-2 rounded-md border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
              <Tv className="h-4 w-4 text-amber-400 shrink-0" />
              <span>TV</span>
            </div>
          )}
          {[
            {
              count: activeCount, label: "En sala", Icon: Users, className: 'border-violet-400/35 bg-violet-400/10 text-violet-300',
              iconClassName: 'text-violet-300'
            },
            {
              count: finalizedCount, label: "Detenidos", Icon: Pause, className: 'border-cyan-400/35 bg-cyan-400/10 text-cyan-300',
              iconClassName: 'text-cyan-300'
            },
            {
              count: paidCount, label: "Pagados", Icon: Check, className: 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300',
              iconClassName: 'text-emerald-300'
            },
            {
              count: selectedForStay.length, label: "Seleccionados", Icon: CheckSquare, className: 'border-sky-400/35 bg-sky-400/10 text-sky-300',
              iconClassName: 'text-sky-300'
            },
          ]
            .filter(({ count }) => count > 0)
            .map(({ count, label, Icon, className, iconClassName }) => (
              <span
                key={label}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${className}`}
              >
                <Icon size={12} className={iconClassName} />
                {count} {label}
              </span>
            ))}
        </div>
      </div>

      {/* Cuerpo de la Tarjeta */}
      <div className="p-5 space-y-4">
        {/* Integrantes del Grupo */}
        {hasMembers ? (
          <div className="space-y-2 rounded-2xl border border-white/8 bg-[#0b1220]/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                Integrantes ({stay.members?.length}):
              </span>
              {unpaidMembersCount > 0 && (
                <button
                  type="button"
                  onClick={() => selectAllUnpaidMembers(stay)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-bold transition ${isAllUnpaidSelected
                    ? 'border-violet-400/40 bg-violet-500/15 text-violet-300 hover:bg-violet-500/25'
                    : 'border-sky-400/30 bg-sky-400/10 text-sky-300 hover:border-sky-400/50 hover:bg-sky-400/15'
                    }`}
                >
                  {isAllUnpaidSelected ? 'Deseleccionar todos' : 'Seleccionar todos'}
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {stay.members?.map((member, index) => {
                const isPaid = member.paymentStatus === 'PAGADO';
                const isSelected = selectedForStay.includes(member.id);
                const memberMinutes =
                  member.status === 'FINALIZADO' && member.totalMinutes
                    ? member.totalMinutes
                    : Math.max(1, Math.ceil((currentTime - new Date(member.startTime).getTime()) / 60000));
                const memberPrice = getPricingForMinutes(memberMinutes, activePricingScheme);

                return (
                  <div
                    key={member.id}
                    role={isPaid ? undefined : 'button'}
                    tabIndex={isPaid ? undefined : 0}
                    aria-pressed={isPaid ? undefined : isSelected}
                    aria-label={
                      isPaid
                        ? `Integrante ${index + 1} ya pagado`
                        : `${isSelected ? 'Deseleccionar' : 'Seleccionar'} integrante ${index + 1} para cobrar`
                    }
                    onClick={() => {
                      if (!isPaid) {
                        toggleMemberSelection(stay.id, member.id);
                      }
                    }}
                    onKeyDown={(event) => {
                      if (!isPaid && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault();
                        toggleMemberSelection(stay.id, member.id);
                      }
                    }}
                    className={`relative overflow-hidden rounded-2xl border px-3 py-3 text-xs transition select-none ${isPaid
                      ? 'border-emerald-400/35 bg-emerald-400/10 text-white cursor-default'
                      : isSelected
                        ? 'border-violet-400/70 bg-violet-500/10 text-white shadow-[0_0_18px_rgba(124,92,255,0.16)] cursor-pointer'
                        : 'border-white/10 bg-[#111a2e]/60 text-slate-300 hover:border-violet-400/40 hover:bg-violet-500/5 cursor-pointer'
                      }`}
                  >
                    <span
                      className={`absolute inset-y-0 left-0 w-1 ${isPaid
                        ? 'bg-emerald-400'
                        : isSelected
                          ? 'bg-violet-400'
                          : member.status === 'FINALIZADO'
                            ? 'bg-cyan-400'
                            : 'bg-transparent'
                        }`}
                    />

                    <div className="flex items-center justify-between gap-3 pl-1">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${isPaid
                          ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                          : member.status === 'FINALIZADO'
                            ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300'
                            : isSelected
                              ? 'border-violet-400/40 bg-violet-400/15 text-violet-300'
                              : 'border-white/10 bg-white/5 text-slate-400'
                          }`}
                      >
                        <UserRound className="h-5 w-5" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-white">Integrante {index + 1}</p>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                          {isPaid ? (
                            <span className="font-semibold text-emerald-300">
                              Pagado - {member.totalMinutes || 1} min
                            </span>
                          ) : member.status === 'FINALIZADO' ? (
                            <span className="font-semibold text-cyan-300">
                              Detenido - {formatStopwatch(member.startTime, member.endTime, member.status, member.totalMinutes)}
                            </span>
                          ) : (
                            <span className="font-semibold text-violet-300">
                              En sala - {formatStopwatch(member.startTime, member.endTime, member.status)}
                            </span>
                          )}

                          {member.yapaPending?.filter(({ availableAt }) => Date.parse(availableAt) <= currentTime).map(({ ordinal }) => (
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

                      <span className="shrink-0 text-sm font-black text-white">Bs {memberPrice}</span>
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
                {stay.totalMinutes || 0} min
              </span>
            </div>
          </div>
        )}

        {/* ── BOTÓN DE COBRO UNIFICADO Y ACCIONES DE ADMIN ── */}
        <div className="pt-2 border-t border-white/8">
          {unpaidMembersCount === 0 && !canPayRemainingCharges ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-[#34d399]/30 bg-[#34d399]/10 py-2.5 px-3 text-xs font-black text-[#6ee7b7]">
              <CheckCircle2 className="h-4 w-4 text-[#34d399]" />
              <span>Grupo Totalmente Saldado</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={selectedForStay.length === 0 && !canPayRemainingCharges}
                onClick={() => handlePaySelected(stay)}
                className="flex-1 min-w-0 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0387C0] via-[#7c5cff] to-[#34d399] py-2.5 px-4 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Banknote className="h-4 w-4 text-[#34d399] shrink-0" />
                <span className="truncate">
                  {canPayRemainingCharges
                    ? 'Cobrar cargos pendientes'
                    : selectedForStay.length === 0
                      ? 'Selecciona integrantes para cobrar'
                      : `Cobrar (${selectedForStay.length} ${selectedForStay.length === 1 ? 'integrante' : 'integrantes'})`}
                </span>
              </button>

              {isAdministrator && (
                <button
                  type="button"
                  onClick={() => onDeleteStay?.(stay)}
                  title="Eliminar estadía (Solo Administrador)"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/20 hover:border-rose-500/50 hover:text-white shrink-0 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4 text-rose-400" />
                  <span className="hidden sm:inline">Eliminar estadía</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
