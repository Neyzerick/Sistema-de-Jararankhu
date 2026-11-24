import { History, X } from 'lucide-react';
import { formatearHora24h } from './formato-hora';
import type { TurnoHistorico } from './tipos-turno';

interface PropiedadesModalHistorialCierres {
  historialTurnos: TurnoHistorico[];
  cargandoHistorial: boolean;
  alCerrar: () => void;
}

export function ModalHistorialCierres({
  historialTurnos,
  cargandoHistorial,
  alCerrar,
}: PropiedadesModalHistorialCierres) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#121a2e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0b1220] px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black text-white">
              <History className="h-5 w-5 text-[#fcd34d]" /> Histórico de cierres
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">Solo visible para Administración.</p>
          </div>
          <button type="button" onClick={alCerrar} className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="Cerrar histórico">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-auto">
          {cargandoHistorial ? (
            <p className="p-10 text-center text-sm text-slate-400">Cargando cierres…</p>
          ) : historialTurnos.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-400">Aún no hay turnos cerrados registrados.</p>
          ) : (
            <table className="min-w-[1040px] w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#0b1220] text-[10px] font-black uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Fecha y turno</th>
                  <th className="px-4 py-3">Horarios</th>
                  <th className="px-4 py-3 text-right">Personas atendidas</th>
                  <th className="px-4 py-3 text-right">Apertura</th>
                  <th className="px-4 py-3 text-right">Cierre físico</th>
                  <th className="px-4 py-3 text-right">Cierre QR</th>
                  <th className="px-4 py-3 text-right">Cierre total</th>
                  <th className="px-4 py-3 text-right">Sueltos siguiente turno</th>
                  <th className="px-4 py-3">Responsables</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {historialTurnos.filter((elemento) => elemento.status === 'CERRADO').map((elemento) => {
                  const cierreFisico = elemento.actualCash ?? 0;
                  const cierreQr = elemento.totalQr ?? 0;
                  const totalCierre = cierreFisico + cierreQr;

                  return (
                    <tr key={elemento.id} className="hover:bg-white/4">
                      <td className="px-4 py-3 font-bold text-white">
                        {new Date(elemento.openedAt).toLocaleDateString('es-BO')} · {elemento.shiftType === 'MANANA' ? 'Mañana' : 'Tarde'}
                      </td>
                      <td className="px-4 py-3 text-slate-400">
                        {formatearHora24h(elemento.openedAt)} — {elemento.closedAt ? formatearHora24h(elemento.closedAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-violet-200">{elemento.attendedPeople}</td>
                      <td className="px-4 py-3 text-right font-mono text-slate-200">Bs {elemento.initialCash.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-white">Bs {cierreFisico.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#67e8f9]">Bs {cierreQr.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono font-black text-emerald-300">Bs {totalCierre.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#fcd34d]">Bs {elemento.cashCarryover.toFixed(2)}</td>
                      <td className="px-4 py-3 text-slate-400">@{elemento.openedBy?.username || '—'} → @{elemento.closedBy?.username || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
