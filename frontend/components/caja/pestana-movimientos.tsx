import { ArrowUpRight, Pencil } from 'lucide-react';
import { formatearHoraBolivia } from '@/lib/hora-estadia';
import type { DatosTurnoActual } from './tipos-turno';
import { FiltrosHistorialCaja, nombresTurnoCaja, type PropiedadesFiltrosHistorialCaja } from './filtros-historial-caja';

interface PropiedadesPestanaMovimientos {
  movimientos: DatosTurnoActual['movements'];
  alCrearNuevo?: () => void;
  alEditar: (movimiento: DatosTurnoActual['movements'][number]) => void;
  puedeEditar: (movimiento: DatosTurnoActual['movements'][number]) => boolean;
  filtros: PropiedadesFiltrosHistorialCaja;
  cargandoMovimientos: boolean;
  error?: string;
}

export function PestanaMovimientos({
  movimientos,
  alCrearNuevo,
  alEditar,
  puedeEditar,
  filtros,
  cargandoMovimientos,
  error,
}: PropiedadesPestanaMovimientos) {
  return (
    <div className="overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-white">
            Detalle de Ingresos y Egresos
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {filtros.esAdministrador
              ? 'Consulta ingresos y egresos por fecha y turno.'
              : 'Ingresos y egresos registrados durante el día de hoy.'}
          </p>
        </div>
        {alCrearNuevo && (
          <button
            type="button"
            onClick={alCrearNuevo}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] px-3.5 py-1.5 text-xs font-black text-white shadow-sm transition hover:opacity-90"
          >
            <ArrowUpRight className="h-3.5 w-3.5" /> + Nuevo Registro
          </button>
        )}
      </div>

      <FiltrosHistorialCaja {...filtros} />

      {cargandoMovimientos ? (
        <div className="py-12 text-center text-xs text-slate-400">Cargando movimientos…</div>
      ) : error ? (
        <div role="alert" className="px-5 py-12 text-center text-xs text-rose-300">{error}</div>
      ) : movimientos.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          No hay ingresos ni egresos para los filtros seleccionados.
        </div>
      ) : (
        <>
          {/* Mobile list */}
          <div className="divide-y divide-white/6 md:hidden">
            {movimientos.map((m) => (
              <div key={m.id} className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${m.type === 'EGRESO'
                        ? 'border-[#fb7185]/30 bg-[#fb7185]/10 text-[#fda4af]'
                        : 'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                        }`}
                    >
                      {m.type}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${m.method === 'QR'
                      ? 'border-[#818cf8]/30 bg-[#7c5cff]/15 text-[#a78bfa]'
                      : 'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                      }`}>
                      {m.method || 'EFECTIVO'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatearHoraBolivia(m.createdAt)}
                      {m.shiftType && ` · ${nombresTurnoCaja[m.shiftType]}`}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-slate-200">{m.reason}</p>
                  {m.method === 'MIXTO' && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Efectivo Bs {Number(m.amountCash ?? 0).toFixed(2)} · QR Bs {Number(m.amountQr ?? 0).toFixed(2)}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={`text-sm font-black ${m.type === 'EGRESO' ? 'text-[#fb7185]' : 'text-[#34d399]'}`}>
                    {m.type === 'EGRESO' ? '-' : '+'} Bs {Number(m.amount).toFixed(2)}
                  </span>
                  {puedeEditar(m) && (
                    <button
                      type="button"
                      onClick={() => alEditar(m)}
                      className="rounded-lg border border-white/10 p-1.5 text-slate-400 transition hover:border-[#7c5cff]/45 hover:bg-[#7c5cff]/15 hover:text-[#c4b5fd]"
                      aria-label={`Editar ${m.type.toLowerCase()} ${m.reason}`}
                      title="Corregir medio de pago"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/6 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Hora</th>
                  <th className="px-5 py-3">Turno</th>
                  <th className="px-5 py-3">Tipo</th>
                  <th className="px-5 py-3">Concepto / Motivo</th>
                  <th className="px-5 py-3 text-center">Medio</th>
                  <th className="px-5 py-3 text-right">Monto</th>
                  <th className="px-5 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {movimientos.map((m) => (
                  <tr key={m.id} className="transition hover:bg-white/3">
                    <td className="px-5 py-3 text-slate-500">
                      {formatearHoraBolivia(m.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-slate-300">
                      {m.shiftType ? nombresTurnoCaja[m.shiftType] : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${m.type === 'EGRESO'
                          ? 'border-[#fb7185]/30 bg-[#fb7185]/10 text-[#fda4af]'
                          : 'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                          }`}
                      >
                        {m.type}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-bold text-slate-200">{m.reason}</td>
                    <td className="px-5 py-3 text-center">
                      <span className="text-[11px] font-bold text-slate-400">
                        {m.method || 'EFECTIVO'}
                      </span>
                      {m.method === 'MIXTO' && (
                        <p className="mt-1 text-[11px] text-slate-400">
                          Efectivo Bs {Number(m.amountCash ?? 0).toFixed(2)} · QR Bs {Number(m.amountQr ?? 0).toFixed(2)}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right font-black">
                      <span className={m.type === 'EGRESO' ? 'text-[#fb7185]' : 'text-[#34d399]'}>
                        {m.type === 'EGRESO' ? '-' : '+'}Bs {Number(m.amount).toFixed(2)}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {puedeEditar(m) && (
                        <button
                          type="button"
                          onClick={() => alEditar(m)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] font-black text-slate-300 transition hover:border-[#7c5cff]/45 hover:bg-[#7c5cff]/15 hover:text-[#c4b5fd]"
                        >
                          <Pencil className="h-3 w-3" /> Editar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
