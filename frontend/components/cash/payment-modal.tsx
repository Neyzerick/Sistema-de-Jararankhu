'use client';

import React, { useState, useMemo } from 'react';

export interface PendingStay {
  id: string;
  clientName: string;
  peopleCount: number;
  totalMinutes?: number | null;
  pricePerHour: number;
  timeCost?: number | null;
  paidAmount?: number | null;
  remainingBalance?: number | null;
  table?: {
    id: string;
    number: number;
    name: string;
  } | null;
}

interface PaymentModalProps {
  stay: PendingStay;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  apiFetch: <T = any>(endpoint: string, options?: RequestInit) => Promise<T>;
}

export function PaymentModal({
  stay,
  isOpen,
  onClose,
  onSuccess,
  apiFetch,
}: PaymentModalProps) {
  const totalCost = Number(stay.timeCost || 0);
  const alreadyPaid = Number(stay.paidAmount || 0);
  const currentBalance = stay.remainingBalance !== undefined && stay.remainingBalance !== null
    ? Number(stay.remainingBalance)
    : Math.max(0, totalCost - alreadyPaid);

  // Modo división de cuenta (HU-M04-06)
  const [splitBill, setSplitBill] = useState(false);
  const [splitCount, setSplitCount] = useState(stay.peopleCount || 2);

  // Método de pago: EFECTIVO o QR (Tarjeta prepago preparada pero oculta en UI)
  const [method, setMethod] = useState<'EFECTIVO' | 'QR'>('EFECTIVO');
  const [amount, setAmount] = useState<string>(currentBalance.toFixed(2));
  const [amountReceived, setAmountReceived] = useState<string>(currentBalance.toFixed(2));
  const [notes, setNotes] = useState('');

  // Estado del recibo digital tras el cobro
  const [completedPayment, setCompletedPayment] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cuota por persona al dividir
  const splitAmountPerPerson = useMemo(() => {
    if (splitCount <= 0) return currentBalance;
    return Number((currentBalance / splitCount).toFixed(2));
  }, [currentBalance, splitCount]);

  // Al activar o cambiar división de cuenta, sugerir cuota de 1 persona
  const handleToggleSplit = (active: boolean) => {
    setSplitBill(active);
    if (active) {
      const quota = (currentBalance / (splitCount || 2)).toFixed(2);
      setAmount(quota);
      setAmountReceived(quota);
    } else {
      setAmount(currentBalance.toFixed(2));
      setAmountReceived(currentBalance.toFixed(2));
    }
  };

  const handleSplitCountChange = (count: number) => {
    const validCount = Math.max(1, count);
    setSplitCount(validCount);
    const quota = (currentBalance / validCount).toFixed(2);
    setAmount(quota);
    setAmountReceived(quota);
  };

  // Cálculo de vuelto en tiempo real
  const change = useMemo(() => {
    if (method !== 'EFECTIVO') return 0;
    const rec = parseFloat(amountReceived);
    const pay = parseFloat(amount);
    if (isNaN(rec) || isNaN(pay) || rec < pay) return 0;
    return Number((rec - pay).toFixed(2));
  }, [method, amount, amountReceived]);

  if (!isOpen) return null;

  const handleQuickCash = (extra: number) => {
    const pay = parseFloat(amount) || 0;
    const currentRec = parseFloat(amountReceived) || pay;
    const updated = Math.max(pay, currentRec + extra);
    setAmountReceived(updated.toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const payAmount = parseFloat(amount);
    if (isNaN(payAmount) || payAmount <= 0) {
      setError('El monto a pagar debe ser mayor a 0');
      return;
    }

    if (payAmount > currentBalance + 0.01) {
      setError(`El monto a pagar no puede superar el saldo pendiente de Bs ${currentBalance.toFixed(2)}`);
      return;
    }

    let parsedReceived: number | undefined = undefined;
    if (method === 'EFECTIVO') {
      parsedReceived = parseFloat(amountReceived);
      if (isNaN(parsedReceived) || parsedReceived < payAmount) {
        setError('El monto recibido en efectivo no puede ser menor al monto a pagar');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const res = await apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({
          stayId: stay.id,
          method,
          amount: payAmount,
          amountReceived: parsedReceived,
          notes: notes.trim() || (splitBill ? `Pago división de cuenta (${splitCount} personas)` : undefined),
        }),
      });

      setCompletedPayment(res);
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Error al procesar el cobro');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* VISTA 1: RECIBO DIGITAL (tras completar pago) */}
        {completedPayment ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-2xl font-black">
              ✓
            </div>

            <div>
              <h3 className="text-xl font-black text-[#1C2627]">
                ¡Pago Registrado Exitosamente!
              </h3>
              <p className="text-xs text-slate-500">
                Comprobante oficial de caja de Jararankhu Anticafé
              </p>
            </div>

            {/* Recibo Estilizado Imprimible */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 text-left text-xs space-y-2.5 font-mono shadow-inner print:border-none print:shadow-none">
              <div className="text-center pb-2 border-b border-dashed border-slate-300">
                <p className="font-black text-sm text-[#1C2627]">JARARANKHU ANTICAFÉ</p>
                <p className="text-[10px] text-slate-500">Sistema de Control y Cobro de Tiempo</p>
                <p className="text-[10px] text-slate-400 mt-1">
                  Fecha: {new Date(completedPayment.createdAt).toLocaleString('es-BO')}
                </p>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-500">Mesa:</span>
                <span className="font-bold text-slate-800">
                  {stay.table ? `Mesa ${stay.table.number} - ${stay.table.name}` : 'Mesa General'}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-500">Cliente:</span>
                <span className="font-bold text-slate-800">{stay.clientName}</span>
              </div>

              {stay.totalMinutes && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Tiempo de Permanencia:</span>
                  <span className="font-bold text-slate-800">{stay.totalMinutes} minutos</span>
                </div>
              )}

              <div className="flex justify-between">
                <span className="text-slate-500">Método de Pago:</span>
                <span className="font-black text-[#086CA2]">{completedPayment.method}</span>
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2 flex justify-between items-center text-sm font-black">
                <span className="text-slate-700">MONTO COBRADO:</span>
                <span className="text-[#C659A2]">Bs {Number(completedPayment.amount).toFixed(2)}</span>
              </div>

              {completedPayment.method === 'EFECTIVO' && (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>Efectivo Recibido:</span>
                    <span>Bs {Number(completedPayment.amountReceived || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                    <span>Cambio / Vuelto:</span>
                    <span>Bs {Number(completedPayment.change || 0).toFixed(2)}</span>
                  </div>
                </>
              )}

              {completedPayment.stay?.paymentStatus === 'PAGADO' ? (
                <div className="mt-2 text-center bg-emerald-100 text-emerald-800 py-1.5 rounded-lg font-black text-xs">
                  ★ CUENTA TOTALMENTE SALDADA ★
                </div>
              ) : (
                <div className="mt-2 text-center bg-amber-100 text-amber-800 py-1.5 rounded-lg font-bold text-[11px]">
                  ℹ️ Pago parcial registrado. Saldo pendiente: Bs{' '}
                  {(totalCost - (completedPayment.stay?.paidAmount || 0)).toFixed(2)}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handlePrintReceipt}
                className="w-1/2 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition flex items-center justify-center gap-1.5"
              >
                🖨️ Imprimir Recibo
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompletedPayment(null);
                  onClose();
                }}
                className="w-1/2 rounded-xl bg-[#1C2627] py-2.5 text-xs font-black text-white hover:bg-black transition shadow-sm"
              >
                Finalizar y Salir
              </button>
            </div>
          </div>
        ) : (
          /* VISTA 2: FORMULARIO DE COBRO */
          <div>
            {/* Cabecera */}
            <div className="bg-[#1C2627] text-white p-5 flex items-center justify-between border-b border-white/10">
              <div>
                <h3 className="text-lg font-black uppercase tracking-wider">
                  Cobrar Cuenta de Estadía
                </h3>
                <p className="text-xs text-white/70">
                  {stay.table ? `Mesa ${stay.table.number}` : 'Mesa'} · {stay.clientName} ({stay.peopleCount} personas)
                </p>
              </div>
              <button
                onClick={onClose}
                className="rounded-lg bg-white/10 p-1.5 text-white/70 hover:bg-white/20 hover:text-white transition"
              >
                ✕
              </button>
            </div>

            {error && (
              <div className="mx-6 mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-600 font-bold border border-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {/* Tarjeta de Resumen de Cuenta (HU-M04-01) */}
              <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Tiempo de permanencia:</span>
                  <span className="font-bold text-slate-800">
                    {stay.totalMinutes ? `${stay.totalMinutes} minutos` : 'Tiempo de estadía'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Costo total calculado:</span>
                  <span className="font-bold text-slate-800">Bs {totalCost.toFixed(2)}</span>
                </div>
                {alreadyPaid > 0 && (
                  <div className="flex justify-between items-center text-emerald-700 font-medium">
                    <span>Abonos previos registrados:</span>
                    <span>-Bs {alreadyPaid.toFixed(2)}</span>
                  </div>
                )}
                <div className="border-t border-slate-200 pt-2 flex justify-between items-center">
                  <span className="font-black text-slate-900 text-sm">SALDO POR COBRAR:</span>
                  <span className="text-xl font-black text-[#C659A2]">
                    Bs {currentBalance.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Opción de Dividir Cuenta Equitativamente (HU-M04-06) */}
              <div className="rounded-xl border border-dashed border-[#086CA2]/40 bg-[#086CA2]/5 p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-black text-[#086CA2] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={splitBill}
                      onChange={(e) => handleToggleSplit(e.target.checked)}
                      className="w-4 h-4 rounded text-[#086CA2] focus:ring-0"
                    />
                    Dividir cuenta equitativamente (Split Bill)
                  </label>
                  {splitBill && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-500">Personas:</span>
                      <input
                        type="number"
                        min="2"
                        max="20"
                        value={splitCount}
                        onChange={(e) => handleSplitCountChange(parseInt(e.target.value, 10) || 2)}
                        className="w-12 text-center rounded border border-slate-300 py-0.5 text-xs font-bold"
                      />
                    </div>
                  )}
                </div>

                {splitBill && (
                  <div className="bg-white p-2.5 rounded-lg border border-[#086CA2]/20 flex justify-between items-center">
                    <span className="text-slate-600 font-medium">
                      Cuota por integrante (1 de {splitCount}):
                    </span>
                    <span className="font-black text-[#086CA2] text-sm">
                      Bs {splitAmountPerPerson.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>

              {/* Selector de Método de Pago (HU-M04-02) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">
                  Método de Pago *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMethod('EFECTIVO')}
                    className={`p-3 rounded-xl border flex flex-col items-center gap-1 transition ${
                      method === 'EFECTIVO'
                        ? 'bg-[#C659A2]/10 border-[#C659A2] text-[#C659A2] font-black shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 font-bold'
                    }`}
                  >
                    <span className="text-2xl">💵</span>
                    <span className="text-xs">Efectivo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMethod('QR')}
                    className={`p-3 rounded-xl border flex flex-col items-center gap-1 transition ${
                      method === 'QR'
                        ? 'bg-[#086CA2]/10 border-[#086CA2] text-[#086CA2] font-black shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 font-bold'
                    }`}
                  >
                    <span className="text-2xl">📱</span>
                    <span className="text-xs">Código QR</span>
                  </button>
                </div>
              </div>

              {/* Monto a Cobrar en este pago */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Monto a Pagar en esta Transacción (Bs.) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">Bs</span>
                  <input
                    type="number"
                    step="0.10"
                    min="0.10"
                    max={currentBalance}
                    required
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      if (method === 'EFECTIVO') {
                        setAmountReceived(e.target.value);
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm font-black text-[#1C2627] focus:border-[#086CA2] focus:outline-none"
                  />
                </div>
              </div>

              {/* DETALLE SEGÚN MÉTODO */}
              {method === 'EFECTIVO' ? (
                /* Cobro en Efectivo (HU-M04-03) */
                <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Efectivo Recibido del Cliente (Bs.) *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">Bs</span>
                      <input
                        type="number"
                        step="0.10"
                        min={parseFloat(amount) || 0}
                        required
                        value={amountReceived}
                        onChange={(e) => setAmountReceived(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm font-black text-slate-900 focus:border-[#C659A2] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Botones rápidos de billetes */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="text-[10px] text-slate-400 font-bold self-center mr-1">Rápido:</span>
                    <button
                      type="button"
                      onClick={() => setAmountReceived(amount)}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Exacto
                    </button>
                    {[10, 20, 50, 100, 200].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => handleQuickCash(val)}
                        className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        +{val}
                      </button>
                    ))}
                  </div>

                  {/* Cambio / Vuelto Calculado */}
                  <div className="border-t border-slate-200 pt-2 flex justify-between items-center">
                    <span className="text-xs font-black text-slate-700 uppercase">
                      Cambio / Vuelto a Entregar:
                    </span>
                    <span className="text-lg font-black text-emerald-600">
                      Bs {change.toFixed(2)}
                    </span>
                  </div>
                </div>
              ) : (
                /* Cobro por QR (HU-M04-04) */
                <div className="rounded-xl bg-[#086CA2]/5 p-4 border border-[#086CA2]/20 text-center space-y-2">
                  <div className="w-28 h-28 bg-white border border-slate-300 rounded-xl mx-auto flex items-center justify-center text-4xl shadow-sm">
                    📱
                  </div>
                  <p className="text-xs font-bold text-slate-700">
                    Muestra el QR del mostrador al cliente por Bs {parseFloat(amount || '0').toFixed(2)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Al verificar la recepción en la app del banco, pulsa &quot;Confirmar Pago&quot;.
                  </p>
                </div>
              )}

              {/* Notas opcionales */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Notas / Observación (Opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Pagó cliente Pedro, mesa 3..."
                  className="w-full rounded-xl border border-slate-300 py-2 px-3 text-xs focus:border-[#086CA2] focus:outline-none"
                />
              </div>

              {/* Botón de Confirmación */}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-1/3 rounded-xl border border-slate-200 py-3 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-2/3 rounded-xl bg-[#C659A2] hover:bg-[#A84386] py-3 text-xs font-black text-white transition shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? 'Procesando...' : `✓ Confirmar Cobro (Bs ${parseFloat(amount || '0').toFixed(2)})`}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
