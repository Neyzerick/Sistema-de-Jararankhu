'use client';

import React, { useState, useMemo } from 'react';
import { Banknote, ClipboardList, Coins, Lock } from 'lucide-react';
import { obtenerMensajeError } from '@/lib/errores';

interface PropiedadesModalArqueo {
  turno: {
    id: string;
    shiftType: 'MANANA' | 'TARDE';
    initialCash: number;
    expectedCash: number;
    totalCashSales: number;
    totalQrSales: number;
    totalSales: number;
    totalCashIn: number;
    totalCashOut: number;
    totalQrIn: number;
    totalQrOut: number;
  };
  abierto: boolean;
  alCerrar: () => void;
  alCompletar: () => void;
  consultarApi: <T = unknown>(rutaApi: string, opciones?: RequestInit) => Promise<T>;
}

// Denominaciones oficiales de Bolivia ordenadas de mayor a menor como en la hoja de Jararankhu
const DENOMINACIONES = [
  { value: 200, label: '200', isCoin: false },
  { value: 100, label: '100', isCoin: false },
  { value: 50, label: '50', isCoin: false },
  { value: 20, label: '20', isCoin: false },
  { value: 10, label: '10', isCoin: false },
  { value: 5, label: '5', isCoin: true },
  { value: 2, label: '2', isCoin: true },
  { value: 1, label: '1', isCoin: true },
  { value: 0.5, label: '0,5', isCoin: true },
  { value: 0.2, label: '0,2', isCoin: true },
  { value: 0.1, label: '0,1', isCoin: true },
];

export function ModalArqueo({
  turno,
  abierto,
  alCerrar,
  alCompletar,
  consultarApi,
}: PropiedadesModalArqueo) {
  // Estado de cantidades para cada denominación
  const [cantidades, establecerCantidades] = useState<Record<string, number>>(() => {
    const inicial: Record<string, number> = {};
    DENOMINACIONES.forEach((d) => {
      inicial[d.value.toString()] = 0;
    });
    return inicial;
  });

  const [notas, establecerNotas] = useState('');
  const [entradaRemanenteEfectivo, establecerEntradaRemanenteEfectivo] = useState('0.00');
  const [enviandoFormulario, establecerEnviandoFormulario] = useState(false);
  const [error, establecerError] = useState<string | null>(null);

  // Calcular subtotal de efectivo físico contado
  const totalEfectivoFisico = useMemo(() => {
    let total = 0;
    DENOMINACIONES.forEach((d) => {
      const cantidad = cantidades[d.value.toString()] || 0;
      total += cantidad * d.value;
    });
    return Number(total.toFixed(2));
  }, [cantidades]);

  // Diferencia contra el efectivo esperado según sistema
  const diferencia = useMemo(() => {
    return Number((totalEfectivoFisico - turno.expectedCash).toFixed(2));
  }, [totalEfectivoFisico, turno.expectedCash]);

  const saldoQr = useMemo(
    () => Number((turno.totalQrSales + turno.totalQrIn - turno.totalQrOut).toFixed(2)),
    [turno.totalQrSales, turno.totalQrIn, turno.totalQrOut],
  );

  const remanenteEfectivo = useMemo(() => {
    const convertido = Number(entradaRemanenteEfectivo);
    return Number.isFinite(convertido) ? convertido : 0;
  }, [entradaRemanenteEfectivo]);
  const efectivoParaRetirar = Number((totalEfectivoFisico - remanenteEfectivo).toFixed(2));

  if (!abierto) return null;

  const cambiarCantidad = (valorTexto: string, variacion: number) => {
    establecerCantidades((anterior) => {
      const actual = anterior[valorTexto] || 0;
      const actualizado = Math.max(0, actual + variacion);
      return { ...anterior, [valorTexto]: actualizado };
    });
  };

  const actualizarCampo = (valorTexto: string, valor: string) => {
    const convertido = parseInt(valor, 10);
    establecerCantidades((anterior) => ({
      ...anterior,
      [valorTexto]: isNaN(convertido) || convertido < 0 ? 0 : convertido,
    }));
  };

  const confirmarFormulario = async (e: React.FormEvent) => {
    e.preventDefault();
    establecerError(null);

    if (diferencia !== 0 && notas.trim().length < 10) {
      establecerError('Registra una observación de al menos 10 caracteres para justificar el faltante o sobrante.');
      return;
    }

    if (!Number.isFinite(remanenteEfectivo) || remanenteEfectivo < 0 || remanenteEfectivo > totalEfectivoFisico) {
      establecerError('El fondo para siguiente turno debe estar entre Bs 0.00 y el efectivo físico contado.');
      return;
    }

    try {
      establecerEnviandoFormulario(true);
      await consultarApi(`/cash/${turno.id}/close`, {
        method: 'POST',
        body: JSON.stringify({
          actualCash: totalEfectivoFisico,
          cashCountDetails: cantidades,
          cashCarryover: remanenteEfectivo,
          notes: notas.trim() || undefined,
        }),
      });
      alCompletar();
      alCerrar();
    } catch (errorCapturado) {
      establecerError(obtenerMensajeError(errorCapturado, 'Error al cerrar el turno'));
    } finally {
      establecerEnviandoFormulario(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-[#0b1220]/75 backdrop-blur-md p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="w-full max-w-4xl rounded-2xl border border-white/10 bg-[#121a2e] text-slate-100 shadow-2xl overflow-hidden my-6">
        {/* Encabezado Réplica Hoja de Arqueos */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#0b1220] p-5 text-white sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5" />
              <h2 className="text-lg font-black uppercase tracking-wider ">
                Arqueo y Cierre de Turno
              </h2>
            </div>
            <p className="mt-1 text-xs text-white/70">
              Jararankhu Anticafé · Conteo Físico de Efectivo y Conciliación
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-center">
              <span className="block text-[10px] font-bold uppercase text-white/60">
                TURNO
              </span>
              <span className="text-sm font-black text-[#FDD263]">
                {turno.shiftType === 'MANANA' ? 'MAÑANA' : 'TARDE'}
              </span>
            </div>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 rounded-xl border border-[#fb7185]/35 bg-[#F86A7B]/10 p-3 text-xs font-bold text-[#fda4af]">
            {error}
          </div>
        )}

        <form onSubmit={confirmarFormulario} className="space-y-6 p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Columna Izquierda: Tabla de Cortes de Efectivo */}
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between border-b border-white/10 pb-1">
                <h3 className="text-sm font-black uppercase tracking-wide text-white">
                  Desglose de Cortes de Efectivo
                </h3>
                <span className="text-xs font-bold text-slate-400">
                  Billetes y Monedas (Bs.)
                </span>
              </div>

              <div className="overflow-hidden rounded-xl border border-white/10 shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-[#0b1220] text-[11px] font-black uppercase tracking-wider text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Corte (Bs.)</th>
                      <th className="px-3 py-2 text-center">Cantidad</th>
                      <th className="px-3 py-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6 font-medium">
                    {DENOMINACIONES.map((d) => {
                      const cantidad = cantidades[d.value.toString()] || 0;
                      const subtotal = Number((cantidad * d.value).toFixed(2));
                      return (
                        <tr
                          key={d.value}
                          className="transition hover:bg-white/4"
                        >
                          <td className="flex items-center gap-1.5 px-3 py-1.5 font-bold text-slate-200">
                            <span className="flex h-4 w-4 items-center justify-center text-slate-400">
                              {d.isCoin ? <Coins className="h-3.5 w-3.5" /> : <Banknote className="h-3.5 w-3.5" />}
                            </span>
                            Bs {d.label}
                          </td>
                          <td className="px-3 py-1">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  cambiarCantidad(d.value.toString(), -1)
                                }
                                className="flex h-6 w-6 items-center justify-center rounded bg-white/10 text-xs font-black text-slate-200 transition hover:bg-white/20"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min="0"
                                value={cantidad === 0 ? '' : cantidad}
                                placeholder="0"
                                onChange={(e) =>
                                  actualizarCampo(
                                    d.value.toString(),
                                    e.target.value,
                                  )
                                }
                                className="w-14 rounded border border-white/10 bg-[#0b1220] py-0.5 text-center text-xs font-bold text-white outline-none placeholder:text-slate-600 focus:border-[#7c5cff]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  cambiarCantidad(d.value.toString(), 1)
                                }
                                className="flex h-6 w-6 items-center justify-center rounded bg-white/10 text-xs font-black text-slate-200 transition hover:bg-white/20"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-1.5 text-right font-bold text-slate-200">
                            Bs {subtotal.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t-2 border-white/15 bg-[#0b1220] text-xs font-black text-slate-200">
                    <tr>
                      <td colSpan={2} className="px-3 py-2.5 uppercase">
                        Sub Total EFECTIVO Físico:
                      </td>
                      <td className="px-3 py-2.5 text-right text-sm text-[#7dd3fc]">
                        Bs {totalEfectivoFisico.toFixed(2)}
                      </td>
                    </tr>
                    <tr className="border-t border-white/10 bg-white/5">
                      <td colSpan={2} className="px-3 py-2 uppercase text-slate-400">
                        Saldo QR esperado (Ventas + Ingresos − Egresos):
                      </td>
                      <td className="px-3 py-2 text-right text-xs text-slate-300">
                        Bs {saldoQr.toFixed(2)}
                      </td>
                    </tr>
                    <tr className="border-t border-white/10 bg-[#7c5cff]/15 text-white">
                      <td colSpan={2} className="px-3 py-2.5 text-[11px] uppercase tracking-wider">
                        TOTAL EFECTIVO FÍSICO + QR:
                      </td>
                      <td className="px-3 py-2.5 text-right text-sm font-black text-[#FDD263]">
                        Bs {(totalEfectivoFisico + saldoQr).toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Columna Derecha: Cuadrante de Cuadre Jararankhu */}
            <div className="space-y-4 lg:col-span-5">
              <h3 className="border-b border-white/10 pb-1 text-sm font-black uppercase tracking-wide text-white">
                Resumen de Cuadre de Caja
              </h3>

              {/* Cuadrante Réplica Hoja Física */}
              <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#0b1220] p-4 text-xs shadow-sm">
                <div className="flex items-center justify-between py-1">
                  <span className="font-bold text-slate-400">SALDO ANTERIOR (Fondo Inicial):</span>
                  <span className="font-black text-slate-200">
                    Bs {turno.initialCash.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 py-1 text-[#6ee7b7]">
                  <span className="font-bold">(+) TOTAL VENTAS EFECTIVO:</span>
                  <span className="font-black">
                    +Bs {turno.totalCashSales.toFixed(2)}
                  </span>
                </div>

                {turno.totalCashIn > 0 && (
                  <div className="flex items-center justify-between border-t border-white/10 py-1 text-[#6ee7b7]">
                    <span className="font-bold">(+) INGRESOS EFECTIVO:</span>
                    <span className="font-black">
                      +Bs {turno.totalCashIn.toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-white/10 py-1 text-[#fda4af]">
                  <span className="font-bold">(-) EGRESOS EFECTIVO:</span>
                  <span className="font-black">
                    -Bs {turno.totalCashOut.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t-2 border-white/15 pt-2">
                  <span className="font-black uppercase text-white">
                    (=) SALDO ESPERADO EN CAJA:
                  </span>
                  <span className="text-base font-black text-white">
                    Bs {turno.expectedCash.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Comparación de Efectivo Contado vs Esperado */}
              <div
                className={`rounded-xl border p-4 transition ${diferencia === 0
                  ? 'bg-[#058148]/15 border-[#34d399]/40 text-[#6ee7b7]'
                  : diferencia > 0
                    ? 'bg-[#0387C0]/15 border-[#38bdf8]/40 text-[#7dd3fc]'
                    : 'bg-[#F86A7B]/15 border-[#fb7185]/40 text-[#fda4af]'
                  }`}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wide">
                    {diferencia === 0
                      ? 'Caja cuadrada exacta'
                      : diferencia > 0
                        ? 'Sobrante en caja'
                        : 'Faltante en caja'}
                  </span>
                  <span className="text-xs font-black">
                    {diferencia === 0
                      ? '0.00'
                      : diferencia > 0
                        ? `+Bs ${diferencia.toFixed(2)}`
                        : `-Bs ${Math.abs(diferencia).toFixed(2)}`}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed opacity-80">
                  {diferencia === 0
                    ? 'El efectivo físico contado coincide al centavo con el saldo esperado por el sistema.'
                    : diferencia > 0
                      ? `Hay Bs ${diferencia.toFixed(2)} de más respecto a lo registrado en sistema. Registra el motivo en observaciones.`
                      : `Faltan Bs ${Math.abs(diferencia).toFixed(2)} para completar el saldo esperado. Por favor justifica el faltante en observaciones.`}
                </p>
              </div>

              <div className="rounded-xl border border-[#fbbf24]/30 bg-[#fbbf24]/10 p-4 text-xs">
                <label className="mb-1.5 block font-black uppercase tracking-wide text-[#fcd34d]">
                  Fondo para siguiente turno (sueltos)
                </label>
                <p className="mb-2 text-[11px] leading-relaxed text-slate-400">
                  Efectivo físico que permanece en caja para cambio. No es un egreso y no altera el cuadre.
                </p>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-500">Bs</span>
                  <input
                    type="number"
                    min="0"
                    max={totalEfectivoFisico}
                    step="0.01"
                    value={entradaRemanenteEfectivo}
                    onChange={(evento) => establecerEntradaRemanenteEfectivo(evento.target.value)}
                    className="w-full rounded-lg border border-[#fbbf24]/25 bg-[#0b1220] py-2 pl-9 pr-3 text-sm font-black text-white outline-none focus:border-[#fbbf24]"
                  />
                </div>
                <div className="mt-2 flex justify-between font-bold text-slate-300">
                  <span>Efectivo a retirar / entregar:</span>
                  <span className="text-white">Bs {Math.max(0, efectivoParaRetirar).toFixed(2)}</span>
                </div>
              </div>

              {/* Observaciones */}
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-300">
                  Observaciones de Cierre {diferencia !== 0 ? '(Obligatorio por diferencia)' : '(Opcional)'}
                </label>
                <textarea
                  rows={3}
                  value={notas}
                  onChange={(e) => establecerNotas(e.target.value)}
                  placeholder="Justificación de diferencias, detalles de egresos o incidencias del turno..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b1220] p-2.5 text-xs text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
                />
              </div>
            </div>
          </div>

          {/* Botones de Acción */}
          <div className="flex flex-col items-center justify-end gap-3 border-t border-white/10 pt-4 sm:flex-row">
            <button
              type="button"
              onClick={alCerrar}
              className="w-full rounded-xl border border-white/10 px-5 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/5 sm:w-auto"
            >
              Cancelar y Seguir Operando
            </button>
            <button
              type="submit"
              disabled={enviandoFormulario}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#7c5cff] px-6 py-2.5 text-xs font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50 sm:w-auto"
            >
              {enviandoFormulario ? (
                'Procesando Cierre...'
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  Confirmar y Cerrar Turno
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
