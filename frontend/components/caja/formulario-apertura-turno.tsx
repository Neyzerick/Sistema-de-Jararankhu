import { Lock, Moon, Sun, Unlock } from 'lucide-react';
import type { SugerenciaApertura } from './tipos-turno';

interface PropiedadesFormularioAperturaTurno {
  tipoTurnoApertura: 'MANANA' | 'TARDE';
  establecerAbiertoTurnoTipo: (valor: 'MANANA' | 'TARDE') => void;
  entradaEfectivoInicial: string;
  establecerEntradaEfectivoInicial: (valor: string) => void;
  notasApertura: string;
  establecerAbiertoNotas: (valor: string) => void;
  abriendoTurno: boolean;
  sugerenciaApertura: SugerenciaApertura | null;
  solicitarAperturaTurno: (evento: React.FormEvent) => void;
}

export function FormularioAperturaTurno({
  tipoTurnoApertura,
  establecerAbiertoTurnoTipo,
  entradaEfectivoInicial,
  establecerEntradaEfectivoInicial,
  notasApertura,
  establecerAbiertoNotas,
  abriendoTurno,
  sugerenciaApertura,
  solicitarAperturaTurno,
}: PropiedadesFormularioAperturaTurno) {
  return (
    <div className="mx-auto max-w-xl overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
      {/* header strip */}
      <div className="flex items-center justify-center gap-3 border-b border-white/8 bg-[#0b1220]/60 py-6">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] shadow-lg">
          <Lock className="h-7 w-7 text-white" />
        </div>
      </div>

      <div className="p-6 sm:p-8 space-y-6">
        <div className="text-center">
          <h2 className="text-xl font-black text-white">
            Caja Cerrada · Iniciar Turno
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Para registrar cobros o movimientos debes abrir un turno con el saldo inicial de caja.
          </p>
        </div>

        <form onSubmit={solicitarAperturaTurno} className="space-y-5">
          {/* Turno */}
          <div>
            <label className="mb-2 block text-[11px] font-black uppercase tracking-wider text-slate-400">
              Turno de Trabajo *
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['MANANA', 'TARDE'] as const).map((t) => {
                const esActivo = tipoTurnoApertura === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => establecerAbiertoTurnoTipo(t)}
                    className={`flex flex-col items-center gap-2 rounded-xl border py-3.5 transition ${esActivo
                      ? 'border-[#7c5cff] bg-[#7c5cff]/15 text-[#a78bfa]'
                      : 'border-white/8 bg-[#0b1220]/60 text-slate-400 hover:border-white/15 hover:bg-white/5'
                      }`}
                  >
                    {t === 'MANANA' ? (
                      <Sun className={`h-6 w-6 ${esActivo ? 'text-[#fbbf24]' : ''}`} />
                    ) : (
                      <Moon className={`h-6 w-6 ${esActivo ? 'text-[#818cf8]' : ''}`} />
                    )}
                    <span className="text-xs font-black">
                      {t === 'MANANA' ? 'Turno Mañana' : 'Turno Tarde'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Saldo Inicial */}
          <div>
            <label className="mb-1.5 block text-[11px] font-black uppercase tracking-wider text-slate-400">
              Saldo Anterior / Fondo Inicial (Bs.) *
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
                Bs
              </span>
              <input
                type="number"
                step="0.10"
                min="0"
                required
                value={entradaEfectivoInicial}
                onChange={(e) => establecerEntradaEfectivoInicial(e.target.value)}
                placeholder="100.00"
                className="w-full rounded-xl border border-white/10 bg-[#0b1220]/80 py-2.5 pl-10 pr-3 text-sm font-black text-white placeholder-slate-600 focus:border-[#7c5cff] focus:outline-none"
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Dinero físico para cambio con el que se inicia la caja.
            </p>
            {sugerenciaApertura && sugerenciaApertura.cashCarryover > 0 && (
              <p className="mt-1 text-[11px] font-semibold text-[#fcd34d]">
                Cargado desde el cierre anterior: Bs {sugerenciaApertura.cashCarryover.toFixed(2)} en sueltos.
              </p>
            )}
          </div>

          {/* Notas */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold text-slate-400">
              Notas / Observación (Opcional)
            </label>
            <input
              type="text"
              value={notasApertura}
              onChange={(e) => establecerAbiertoNotas(e.target.value)}
              placeholder="Ej. Apertura a cargo de cajero..."
              className="w-full rounded-xl border border-white/10 bg-[#0b1220]/80 py-2 px-3 text-xs text-white placeholder-slate-600 focus:border-[#7c5cff] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={abriendoTurno}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] py-3 text-xs font-black text-white shadow-lg transition hover:opacity-90 disabled:opacity-50"
          >
            {abriendoTurno ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Iniciando Turno...
              </>
            ) : (
              <>
                <Unlock className="h-4 w-4" />
                Abrir Turno de Caja
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
