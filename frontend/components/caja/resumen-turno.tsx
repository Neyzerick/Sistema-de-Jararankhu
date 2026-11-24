import { Banknote, Pencil, TrendingDown, TrendingUp, Users, Wallet } from 'lucide-react';
import { formatearHora24h } from './formato-hora';
import type { DatosTurnoActual } from './tipos-turno';

interface PropiedadesResumenTurno {
  turno: DatosTurnoActual;
  nombreUsuario: string | undefined;
  cantidadEstadiasActivas: number;
  editandoEfectivoInicial: boolean;
  entradaCorreccionEfectivo: string;
  establecerEntradaCorreccionEfectivo: (valor: string) => void;
  alCancelarEdicion: () => void;
  guardandoEfectivoInicial: boolean;
  iniciarEdicionEfectivo: () => void;
  confirmarEfectivoInicial: () => void;
  saldoTotalEfectivo: number;
  saldoTotalQr: number;
  ingresosEnEfectivo: number;
  ingresosEnQr: number;
}

export function ResumenTurno({
  turno,
  nombreUsuario,
  cantidadEstadiasActivas,
  editandoEfectivoInicial,
  entradaCorreccionEfectivo,
  establecerEntradaCorreccionEfectivo,
  alCancelarEdicion,
  guardandoEfectivoInicial,
  iniciarEdicionEfectivo,
  confirmarEfectivoInicial,
  saldoTotalEfectivo,
  saldoTotalQr,
  ingresosEnEfectivo,
  ingresosEnQr,
}: PropiedadesResumenTurno) {
  const totalIngresos = (turno.totalSales || 0) + (turno.totalCashIn || 0) + (turno.totalQrIn || 0);
  const totalEgresos = (turno.totalCashOut || 0) + (turno.totalQrOut || 0);
  const total = saldoTotalEfectivo + saldoTotalQr;

  return (
    <div className="overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
      {/* top strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#34d399]" />
          <span className="text-sm font-black uppercase tracking-wide text-white">
            Turno Activo: {turno.shiftType === 'MANANA' ? 'Mañana (M)' : 'Tarde (T)'}
          </span>
          <span className="rounded-full border border-[#34d399]/30 bg-[#34d399]/10 px-2 py-0.5 text-[10px] font-black uppercase text-[#6ee7b7]">
            Abierto
          </span>
        </div>
        <p className="text-[11px] text-slate-400">
          Apertura:{' '}
          <strong className="text-slate-300">
            {formatearHora24h(turno.openedAt)}
          </strong>{' '}
          · Responsable:{' '}
          <strong className="text-slate-300">@{turno.openedBy?.username || nombreUsuario}</strong>
        </p>
      </div>

      {/* Metric grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3 sm:gap-4 sm:p-5">
        {/* Saldo Anterior */}
        <div className="rounded-2xl border border-white/8 bg-[#0b1220]/60 p-3 sm:p-4">
          <div className="mb-1.5 flex items-center justify-between sm:mb-2">
            <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400 sm:text-[11px] sm:tracking-wider">
              Saldo Anterior
            </span>
            {turno.canEditInitialCash && !editandoEfectivoInicial ? (
              <button type="button" onClick={iniciarEdicionEfectivo} className="flex h-6 items-center gap-1 rounded-md bg-[#7c5cff]/15 px-1.5 text-[9px] font-bold text-[#c4b5fd] transition hover:bg-[#7c5cff]/25" aria-label="Editar saldo anterior">
                <Pencil className="h-3 w-3" /> Editar
              </button>
            ) : (
              <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#7c5cff]/15 sm:h-7 sm:w-7">
                <Wallet className="h-3 w-3 text-[#a78bfa] sm:h-3.5 sm:w-3.5" />
              </div>
            )}
          </div>
          {editandoEfectivoInicial ? (
            <div className="space-y-1.5">
              <input type="number" min="0" step="0.10" value={entradaCorreccionEfectivo} onChange={(e) => establecerEntradaCorreccionEfectivo(e.target.value)} className="w-full rounded-lg border border-[#7c5cff]/50 bg-[#111a2e] px-2 py-1 text-base font-black text-white outline-none focus:border-[#a78bfa] sm:text-lg" aria-label="Nuevo saldo anterior" />
              <div className="flex gap-1.5">
                <button type="button" onClick={alCancelarEdicion} className="flex-1 rounded-md bg-white/5 py-1 text-[9px] font-bold text-slate-300 hover:bg-white/10">Cancelar</button>
                <button type="button" onClick={confirmarEfectivoInicial} disabled={guardandoEfectivoInicial} className="flex-1 rounded-md bg-[#7c5cff] py-1 text-[9px] font-bold text-white hover:bg-[#8b72ff] disabled:opacity-50">{guardandoEfectivoInicial ? '...' : 'Guardar'}</button>
              </div>
            </div>
          ) : (
            <>
              <span className="block text-lg font-black text-white sm:text-2xl">Bs {turno.initialCash.toFixed(2)}</span>
              <span className="mt-0.5 block text-[9px] text-slate-500 sm:text-[10px]">Fondo inicial de caja</span>
            </>
          )}
        </div>

        {/* Total Ingresos */}
        <div className="rounded-2xl border border-[#34d399]/20 bg-[#34d399]/5 p-3 sm:p-4">
          <div className="mb-1.5 flex items-center justify-between sm:mb-2">
            <span className="text-[9px] font-bold uppercase tracking-wide text-[#6ee7b7] sm:text-[11px] sm:tracking-wider">
              (+) Ingresos
            </span>
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#34d399]/15 sm:h-7 sm:w-7">
              <TrendingUp className="h-3 w-3 text-[#34d399] sm:h-3.5 sm:w-3.5" />
            </div>
          </div>
          <span className="block text-lg font-black text-[#34d399] sm:text-2xl">
            Bs {totalIngresos.toFixed(2)}
          </span>
          <div className="mt-1.5 space-y-0.5 text-[9px] text-slate-400 sm:text-[10px]">
            <div className="flex justify-between">
              <span>Efectivo:</span>
              <span className="font-bold text-slate-300">Bs {ingresosEnEfectivo.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>QR:</span>
              <span className="font-bold text-slate-300">Bs {ingresosEnQr.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Total Egresos */}
        <div className="rounded-2xl border border-[#fb7185]/20 bg-[#fb7185]/5 p-3 sm:p-4">
          <div className="mb-1.5 flex items-center justify-between sm:mb-2">
            <span className="text-[9px] font-bold uppercase tracking-wide text-[#fda4af] sm:text-[11px] sm:tracking-wider">
              (-) Egresos
            </span>
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#fb7185]/15 sm:h-7 sm:w-7">
              <TrendingDown className="h-3 w-3 text-[#fb7185] sm:h-3.5 sm:w-3.5" />
            </div>
          </div>
          <span className="block text-lg font-black text-[#fb7185] sm:text-2xl">
            Bs {totalEgresos.toFixed(2)}
          </span>
          <div className="mt-1.5 space-y-0.5 text-[9px] text-slate-400 sm:text-[10px]">
            <div className="flex justify-between">
              <span>Efectivo:</span>
              <span className="font-bold text-slate-300">Bs {turno.totalCashOut.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>QR:</span>
              <span className="font-bold text-slate-300">Bs {turno.totalQrOut.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Saldo por método */}
        <div className="rounded-2xl border border-[#FDD263]/20 bg-gradient-to-br from-[#FDD263]/10 to-[#fbbf24]/5 p-3 sm:p-4">
          <div className="mb-1.5 flex items-center justify-between sm:mb-2">
            <span className="text-[9px] font-bold uppercase tracking-wide text-[#fcd34d] sm:text-[11px] sm:tracking-wider">
              Saldo caja + QR
            </span>
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FDD263]/15 sm:h-7 sm:w-7">
              <Banknote className="h-3 w-3 text-[#FDD263] sm:h-3.5 sm:w-3.5" />
            </div>
          </div>
          <span className="block text-lg font-black text-[#fcd34d] sm:text-2xl">
            Bs {total.toFixed(2)}
          </span>
          <div className="mt-1.5 space-y-0.5 text-[9px] text-slate-400 sm:text-[10px]">
            <div className="flex justify-between">
              <span>Efectivo</span>
              <span className="font-bold text-slate-300">Bs {saldoTotalEfectivo.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>QR: </span>
              <span className="font-bold text-slate-300">Bs {saldoTotalQr.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-white/8 bg-[#0b1220]/35 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0387C0]/15 text-[#67e8f9]">
            <Users className="h-3.5 w-3.5" />
          </span>
          Total de estadías activas
        </div>
        <span className="rounded-full border border-[#67e8f9]/25 bg-[#0387C0]/10 px-2.5 py-1 text-sm font-black text-[#a5f3fc]">
          {cantidadEstadiasActivas}
        </span>
      </div>
    </div>
  );
}
