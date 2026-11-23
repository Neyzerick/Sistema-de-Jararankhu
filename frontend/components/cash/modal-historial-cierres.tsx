import { History, X } from 'lucide-react';
import { formatStrict24h } from './formato-hora';
import type { ShiftHistoryItem } from './tipos-turno';

interface Props {
  shiftHistory: ShiftHistoryItem[];
  isLoadingHistory: boolean;
  onClose: () => void;
}

export function ModalHistorialCierres({
  shiftHistory,
  isLoadingHistory,
  onClose,
}: Props) {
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
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="Cerrar histórico">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-auto">
          {isLoadingHistory ? (
            <p className="p-10 text-center text-sm text-slate-400">Cargando cierres…</p>
          ) : shiftHistory.length === 0 ? (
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
                {shiftHistory.filter((item) => item.status === 'CERRADO').map((item) => {
                  const physicalClosing = item.actualCash ?? 0;
                  const qrClosing = item.totalQr ?? 0;
                  const totalClosing = physicalClosing + qrClosing;

                  return (
                    <tr key={item.id} className="hover:bg-white/4">
                      <td className="px-4 py-3 font-bold text-white">
                        {new Date(item.openedAt).toLocaleDateString('es-BO')} · {item.shiftType === 'MANANA' ? 'Mañana' : 'Tarde'}
                      </td>
                      <td className="px-4 py-3 text-slate-400">
                        {formatStrict24h(item.openedAt)} — {item.closedAt ? formatStrict24h(item.closedAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-violet-200">{item.attendedPeople}</td>
                      <td className="px-4 py-3 text-right font-mono text-slate-200">Bs {item.initialCash.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-white">Bs {physicalClosing.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#67e8f9]">Bs {qrClosing.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono font-black text-emerald-300">Bs {totalClosing.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#fcd34d]">Bs {item.cashCarryover.toFixed(2)}</td>
                      <td className="px-4 py-3 text-slate-400">@{item.openedBy?.username || '—'} → @{item.closedBy?.username || '—'}</td>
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
