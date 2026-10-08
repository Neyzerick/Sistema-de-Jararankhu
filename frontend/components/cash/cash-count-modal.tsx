'use client';

import React, { useState, useMemo } from 'react';
import { Banknote, ClipboardList, Coins, Lock, X } from 'lucide-react';

interface CashCountModalProps {
  shift: {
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
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  apiFetch: <T = any>(endpoint: string, options?: RequestInit) => Promise<T>;
}

// Denominaciones oficiales de Bolivia ordenadas de mayor a menor como en la hoja de Jararankhu
const DENOMINATIONS = [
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

export function CashCountModal({
  shift,
  isOpen,
  onClose,
  onSuccess,
  apiFetch,
}: CashCountModalProps) {
  // Estado de cantidades para cada denominación
  const [counts, setCounts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    DENOMINATIONS.forEach((d) => {
      initial[d.value.toString()] = 0;
    });
    return initial;
  });

  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Calcular subtotal de efectivo físico contado
  const physicalCashTotal = useMemo(() => {
    let total = 0;
    DENOMINATIONS.forEach((d) => {
      const count = counts[d.value.toString()] || 0;
      total += count * d.value;
    });
    return Number(total.toFixed(2));
  }, [counts]);

  // Diferencia contra el efectivo esperado según sistema
  const difference = useMemo(() => {
    return Number((physicalCashTotal - shift.expectedCash).toFixed(2));
  }, [physicalCashTotal, shift.expectedCash]);

  if (!isOpen) return null;

  const handleCountChange = (valueStr: string, delta: number) => {
    setCounts((prev) => {
      const current = prev[valueStr] || 0;
      const updated = Math.max(0, current + delta);
      return { ...prev, [valueStr]: updated };
    });
  };

  const handleInputChange = (valueStr: string, val: string) => {
    const parsed = parseInt(val, 10);
    setCounts((prev) => ({
      ...prev,
      [valueStr]: isNaN(parsed) || parsed < 0 ? 0 : parsed,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      setIsSubmitting(true);
      await apiFetch(`/cash/${shift.id}/close`, {
        method: 'POST',
        body: JSON.stringify({
          actualCash: physicalCashTotal,
          cashCountDetails: counts,
          notes: notes.trim() || undefined,
        }),
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error al cerrar el turno');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Encabezado Réplica Hoja de Arqueos */}
        <div className="bg-[#1C2627] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5" />
              <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wider">
                Arqueo y Cierre de Turno
              </h2>
            </div>
            <p className="text-xs text-white/70 mt-1">
              Jararankhu Anticafé · Conteo Físico de Efectivo y Conciliación
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white/10 px-3 py-1.5 text-center border border-white/20">
              <span className="block text-[10px] uppercase font-bold text-white/60">
                TURNO
              </span>
              <span className="text-sm font-black text-[#FDD263]">
                {shift.shiftType === 'MANANA' ? 'M (MAÑANA)' : 'T (TARDE)'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-white/10 p-2 text-white/80 hover:bg-white/20 hover:text-white transition"
              aria-label="Cerrar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-600 font-bold border border-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Columna Izquierda: Tabla de Cortes de Efectivo */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                <h3 className="text-sm font-black text-[#1C2627] uppercase tracking-wide">
                  Desglose de Cortes de Efectivo
                </h3>
                <span className="text-xs text-slate-500 font-bold">
                  Billetes y Monedas (Bs.)
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-black uppercase tracking-wider text-[11px] border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Corte (Bs.)</th>
                      <th className="py-2 px-3 text-center">Cantidad</th>
                      <th className="py-2 px-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {DENOMINATIONS.map((d) => {
                      const count = counts[d.value.toString()] || 0;
                      const subtotal = Number((count * d.value).toFixed(2));
                      return (
                        <tr
                          key={d.value}
                          className="hover:bg-slate-50/80 transition"
                        >
                          <td className="py-1.5 px-3 font-bold text-slate-800 flex items-center gap-1.5">
                            <span className="flex h-4 w-4 items-center justify-center text-slate-500">
                              {d.isCoin ? <Coins className="h-3.5 w-3.5" /> : <Banknote className="h-3.5 w-3.5" />}
                            </span>
                            Bs {d.label}
                          </td>
                          <td className="py-1 px-3">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleCountChange(d.value.toString(), -1)
                                }
                                className="w-6 h-6 rounded bg-slate-200 text-slate-700 font-black hover:bg-slate-300 transition text-xs flex items-center justify-center"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min="0"
                                value={count === 0 ? '' : count}
                                placeholder="0"
                                onChange={(e) =>
                                  handleInputChange(
                                    d.value.toString(),
                                    e.target.value,
                                  )
                                }
                                className="w-14 text-center rounded border border-slate-300 py-0.5 text-xs font-bold text-[#1C2627] focus:border-[#086CA2] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleCountChange(d.value.toString(), 1)
                                }
                                className="w-6 h-6 rounded bg-slate-200 text-slate-700 font-black hover:bg-slate-300 transition text-xs flex items-center justify-center"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="py-1.5 px-3 text-right font-bold text-slate-800">
                            Bs {subtotal.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t-2 border-slate-300 font-black text-xs text-slate-800">
                    <tr>
                      <td colSpan={2} className="py-2.5 px-3 uppercase">
                        Sub Total EFECTIVO Físico:
                      </td>
                      <td className="py-2.5 px-3 text-right text-sm text-[#086CA2]">
                        Bs {physicalCashTotal.toFixed(2)}
                      </td>
                    </tr>
                    <tr className="bg-slate-100/70 border-t border-slate-200">
                      <td colSpan={2} className="py-2 px-3 uppercase text-slate-600">
                        Sub Total QR (Ventas + Cobros):
                      </td>
                      <td className="py-2 px-3 text-right text-xs text-slate-700">
                        Bs {shift.totalQrSales.toFixed(2)}
                      </td>
                    </tr>
                    <tr className="bg-[#1C2627] text-white border-t border-white/20">
                      <td colSpan={2} className="py-2.5 px-3 uppercase tracking-wider text-[11px]">
                        TOTAL FÍSICO + QR:
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-sm text-[#FDD263]">
                        Bs {(physicalCashTotal + shift.totalQrSales).toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Columna Derecha: Cuadrante de Cuadre Jararankhu */}
            <div className="lg:col-span-5 space-y-4">
              <h3 className="text-sm font-black text-[#1C2627] uppercase tracking-wide pb-1 border-b border-slate-200">
                Resumen de Cuadre de Caja
              </h3>

              {/* Cuadrante Réplica Hoja Física */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/60 shadow-sm text-xs">
                <div className="flex justify-between items-center py-1">
                  <span className="font-bold text-slate-600">SALDO ANTERIOR (Fondo Inicial):</span>
                  <span className="font-black text-slate-900">
                    Bs {shift.initialCash.toFixed(2)}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-t border-slate-200 text-emerald-700">
                  <span className="font-bold">(+) TOTAL VENTAS EFECTIVO:</span>
                  <span className="font-black">
                    +Bs {shift.totalCashSales.toFixed(2)}
                  </span>
                </div>

                {shift.totalCashIn > 0 && (
                  <div className="flex justify-between items-center py-1 border-t border-slate-200 text-emerald-700">
                    <span className="font-bold">(+) INGRESOS CAJA CHICA:</span>
                    <span className="font-black">
                      +Bs {shift.totalCashIn.toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between items-center py-1 border-t border-slate-200 text-rose-600">
                  <span className="font-bold">(-) TOTAL GASTOS (Egresos):</span>
                  <span className="font-black">
                    -Bs {shift.totalCashOut.toFixed(2)}
                  </span>
                </div>

                <div className="border-t-2 border-slate-300 pt-2 flex justify-between items-center">
                  <span className="font-black text-slate-900 uppercase">
                    (=) SALDO ESPERADO EN CAJA:
                  </span>
                  <span className="text-base font-black text-slate-900">
                    Bs {shift.expectedCash.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Comparación de Efectivo Contado vs Esperado */}
              <div
                className={`rounded-xl p-4 border transition ${
                  difference === 0
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : difference > 0
                    ? 'bg-blue-50 border-blue-300 text-blue-900'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-extrabold uppercase tracking-wide">
                    {difference === 0
                      ? 'Caja cuadrada exacta'
                      : difference > 0
                      ? 'Sobrante en caja'
                      : 'Faltante en caja'}
                  </span>
                  <span className="text-xs font-black">
                    {difference === 0
                      ? '0.00'
                      : difference > 0
                      ? `+Bs ${difference.toFixed(2)}`
                      : `-Bs ${Math.abs(difference).toFixed(2)}`}
                  </span>
                </div>
                <p className="text-[11px] opacity-80 leading-relaxed">
                  {difference === 0
                    ? 'El efectivo físico contado coincide al centavo con el saldo esperado por el sistema.'
                    : difference > 0
                    ? `Hay Bs ${difference.toFixed(2)} de más respecto a lo registrado en sistema. Registra el motivo en observaciones.`
                    : `Faltan Bs ${Math.abs(difference).toFixed(2)} para completar el saldo esperado. Por favor justifica el faltante en observaciones.`}
                </p>
              </div>

              {/* Observaciones */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wide">
                  Observaciones de Cierre (Opcional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Justificación de diferencias, detalles de egresos o incidencias del turno..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-[#1C2627] focus:border-[#086CA2] focus:outline-none focus:ring-1 focus:ring-[#086CA2]"
                />
              </div>
            </div>
          </div>

          {/* Botones de Acción */}
          <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row gap-3 justify-end items-center">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              Cancelar y Seguir Operando
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#1C2627] hover:bg-black text-xs font-black text-white transition shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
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
