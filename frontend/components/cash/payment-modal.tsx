'use client';

import React, { useState, useMemo } from 'react';
import { Banknote, Check, Coffee, Printer, QrCode, User, X } from 'lucide-react';

// =========================================================================
// TODO: CONFIGURACIÓN DE PRECIOS DEL MENÚ
// Cuando tu jefe defina la lista de precios oficial para los consumos adicionales,
// puedes establecerlos aquí o conectarlos con la base de datos:
//
// export const MENU_PRICES: Record<string, number> = {
//   'Café Americano': 7.00,
//   'Capuchino': 10.00,
//   'Frappuccino': 15.00,
//   'Soda Italiana': 12.00,
//   'Té / Infusión': 6.00,
// };
// =========================================================================

export interface AdditionalOrderItem {
  id: string;
  menuItemId: number;
  name: string;
  quantity: number;
  variant?: string | null;
  notes?: string | null;
  isComplimentary: boolean;
  unitPrice?: number | null;
}

export interface StayMemberPendingItem {
  id: string;
  stayId: string;
  name: string;
  startTime: string;
  endTime?: string | null;
  totalMinutes?: number | null;
  timeCost?: number | null;
  paidAmount?: number | null;
  status: 'ACTIVO' | 'FINALIZADO' | 'EXONERADO';
  paymentStatus: 'PENDIENTE' | 'PAGADO' | 'EXONERADO';
  elapsedMinutes?: number;
}

export interface PendingStay {
  id: string;
  stayId?: string;
  clientName: string;
  peopleCount: number;
  startTime?: string | null;
  endTime?: string | null;
  status?: string;
  paymentStatus?: string;
  totalMinutes?: number | null;
  timeCost?: number | null;
  paidAmount?: number | null;
  remainingBalance?: number | null;
  stayMemberId?: string | null;
  stayMemberIds?: string[] | null;
  memberName?: string | null;
  selectedMembersList?: Array<{ id: string; name: string; totalMinutes?: number | null; status?: string }>;
  members?: StayMemberPendingItem[];
  finalizedUnpaidCount?: number;
  activeMembersCount?: number;
  paidMembersCount?: number;
  additionalOrders?: AdditionalOrderItem[];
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
  // En este nuevo flujo, el cajero define manualmente el monto a cobrar
  const defaultAmount = stay.timeCost && Number(stay.timeCost) > 0
    ? Number(stay.timeCost).toFixed(2)
    : '';

  const [method, setMethod] = useState<'EFECTIVO' | 'QR'>('EFECTIVO');
  const [amount, setAmount] = useState<string>(defaultAmount);
  const [amountReceived, setAmountReceived] = useState<string>(defaultAmount);
  const [notes, setNotes] = useState('');

  // Estado del recibo digital tras el cobro
  const [completedPayment, setCompletedPayment] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cálculo de vuelto en tiempo real para efectivo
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
      setError('Por favor ingresa un monto válido mayor a 0 Bs.');
      return;
    }

    let parsedReceived: number | undefined = undefined;
    if (method === 'EFECTIVO') {
      parsedReceived = parseFloat(amountReceived);
      if (isNaN(parsedReceived) || parsedReceived < payAmount) {
        setError('El efectivo recibido no puede ser menor al monto a cobrar');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const isMulti = stay.stayMemberIds && stay.stayMemberIds.length > 1;
      const isSingle = stay.stayMemberId || (stay.stayMemberIds && stay.stayMemberIds.length === 1);

      const defaultNote = isMulti
        ? `Cobro conjunto (${stay.stayMemberIds!.length} personas) - Grupo: ${stay.clientName}`
        : isSingle
        ? `Cobro a ${stay.memberName || 'integrante'} - Grupo: ${stay.clientName}`
        : `Cobro grupo completo: ${stay.clientName}`;

      const res = await apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({
          stayId: stay.stayId || stay.id,
          stayMemberId: stay.stayMemberId || (stay.stayMemberIds && stay.stayMemberIds.length === 1 ? stay.stayMemberIds[0] : undefined),
          stayMemberIds: stay.stayMemberIds && stay.stayMemberIds.length > 0 ? stay.stayMemberIds : undefined,
          method,
          amount: payAmount,
          amountReceived: parsedReceived,
          notes: notes.trim() || defaultNote,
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

  const isMultiMember = stay.stayMemberIds && stay.stayMemberIds.length > 1;
  const isSingleMember = Boolean(stay.stayMemberId || (stay.stayMemberIds && stay.stayMemberIds.length === 1));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/70 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#121a2e] text-slate-100 shadow-2xl overflow-hidden my-6">
        {/* VISTA 1: RECIBO DIGITAL */}
        {completedPayment ? (
          <div className="p-6 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#34d399]/20 text-[#34d399]">
              <Check className="h-7 w-7" strokeWidth={3} />
            </div>

            <div>
              <h3 className="text-xl font-black text-white">
                ¡Cobro Registrado con Éxito!
              </h3>
              <p className="text-xs text-slate-400">
                Comprobante de caja de Jararankhu Anticafé
              </p>
            </div>

            {/* Recibo */}
            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#0b1220] p-5 text-left font-mono text-xs shadow-inner print:border-none print:shadow-none">
              <div className="border-b border-dashed border-white/15 pb-2 text-center">
                <p className="text-sm font-black text-white">JARARANKHU ANTICAFÉ</p>
                <p className="text-[10px] text-slate-400">Control de Tiempo y Cobro</p>
                <p className="mt-1 text-[10px] text-slate-500">
                  Fecha: {new Date(completedPayment.createdAt).toLocaleString('es-BO')}
                </p>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-400">
                  {isMultiMember ? 'Integrantes Cobrados:' : 'Cliente / Miembro:'}
                </span>
                <span className="font-bold text-slate-200 text-right">
                  {isMultiMember
                    ? `${stay.selectedMembersList ? stay.selectedMembersList.map((m) => m.name).join(', ') : `${stay.stayMemberIds?.length} personas`}`
                    : (stay.memberName || stay.clientName)}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-400">Grupo / Mesa:</span>
                <span className="font-bold text-slate-300">{stay.clientName}</span>
              </div>

              {stay.totalMinutes && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Tiempo de Permanencia:</span>
                  <span className="font-bold text-slate-200">{stay.totalMinutes} minutos</span>
                </div>
              )}

              <div className="flex justify-between">
                <span className="text-slate-400">Método de Pago:</span>
                <span className="font-black text-[#7dd3fc]">{completedPayment.method}</span>
              </div>

              <div className="flex items-center justify-between border-t border-dashed border-white/15 pt-2 text-sm font-black">
                <span className="text-slate-200">MONTO COBRADO:</span>
                <span className="text-[#34d399]">Bs {Number(completedPayment.amount).toFixed(2)}</span>
              </div>

              {completedPayment.method === 'EFECTIVO' && (
                <>
                  <div className="flex justify-between text-slate-400">
                    <span>Efectivo Recibido:</span>
                    <span>Bs {Number(completedPayment.amountReceived || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between rounded bg-[#34d399]/10 px-2 py-1 font-bold text-[#6ee7b7]">
                    <span>Cambio / Vuelto:</span>
                    <span>Bs {Number(completedPayment.change || 0).toFixed(2)}</span>
                  </div>
                </>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handlePrintReceipt}
                className="flex w-1/2 items-center justify-center gap-1.5 rounded-xl border border-white/10 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/5"
              >
                <Printer className="h-4 w-4" />
                Imprimir Recibo
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompletedPayment(null);
                  onClose();
                }}
                className="w-1/2 rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] py-2.5 text-xs font-black text-white shadow-sm transition hover:brightness-110"
              >
                Finalizar y Salir
              </button>
            </div>
          </div>
        ) : (
          /* VISTA 2: FORMULARIO DE COBRO MANUAL */
          <div>
            {/* Cabecera */}
            <div className="flex items-center justify-between border-b border-white/10 bg-[#0b1220] p-5 text-white">
              <div>
                <h3 className="text-lg font-black uppercase tracking-wider flex items-center gap-2">
                  <Banknote className="h-5 w-5 text-[#34d399]" />
                  {isMultiMember
                    ? `Cobrar Seleccionados (${stay.stayMemberIds?.length})`
                    : isSingleMember
                    ? `Cobro a ${stay.memberName}`
                    : 'Cobrar Cuenta de Estadía'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isMultiMember
                    ? `Cobro conjunto de ${stay.stayMemberIds?.length} personas · Grupo: ${stay.clientName}`
                    : isSingleMember
                    ? `Salida individual · Grupo: ${stay.clientName}`
                    : `Grupo: ${stay.clientName} (${stay.peopleCount} personas)`}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-white/10 p-1.5 text-white/70 transition hover:bg-white/20 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mx-6 mt-4 rounded-xl border border-[#fb7185]/35 bg-[#fb7185]/10 p-3 text-xs font-bold text-[#fda4af]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Resumen del tiempo */}
              <div className="rounded-xl border border-white/10 bg-[#0b1220] p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Permanencia Grupo:</span>
                  <span className="font-black text-white text-sm">
                    {stay.totalMinutes ? `${stay.totalMinutes} minutos` : 'Tiempo de estadía'}
                  </span>
                </div>

                {isSingleMember && stay.memberName && (
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Integrante:</span>
                    <span className="font-bold text-slate-200 flex items-center gap-1">
                      <User className="h-3.5 w-3.5 text-[#a78bfa]" /> {stay.memberName}
                    </span>
                  </div>
                )}

                {isMultiMember && stay.selectedMembersList && (
                  <div className="pt-2 border-t border-white/8 space-y-1.5">
                    <span className="text-[10px] font-black uppercase text-slate-400 block">
                      Personas seleccionadas a cobrar:
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {stay.selectedMembersList.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between rounded-lg border border-white/5 bg-white/5 px-2.5 py-1 text-[11px]"
                        >
                          <span className="font-bold text-slate-200 truncate">{m.name}</span>
                          <span className="text-[10px] text-[#6ee7b7] shrink-0 font-medium ml-1">
                            {m.totalMinutes || 1} min
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Consumos adicionales del menú si existen */}
              {stay.additionalOrders && stay.additionalOrders.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#0b1220]/60 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase text-[#fcd34d] flex items-center gap-1.5">
                      <Coffee className="h-3.5 w-3.5" /> Consumos Adicionales del Grupo:
                    </span>
                    <span className="text-[10px] text-slate-500 italic">
                      (Suma al cobro según corresponda)
                    </span>
                  </div>
                  <div className="divide-y divide-white/6 text-xs">
                    {stay.additionalOrders.map((ord) => (
                      <div key={ord.id} className="py-1.5 flex justify-between items-center text-slate-300">
                        <div>
                          <span className="font-bold text-white">{ord.quantity}x {ord.name}</span>
                          {ord.variant && <span className="text-slate-400 text-[11px]"> · {ord.variant}</span>}
                          {ord.notes && <span className="text-slate-500 text-[10px] block">({ord.notes})</span>}
                        </div>
                        {/* TODO: Si tienes precios definidos, aquí puedes mostrar: Bs {ord.unitPrice} */}
                        <span className="text-[11px] font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded">
                          Adicional
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Selector de Método de Pago */}
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-400">
                  Método de Pago *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMethod('EFECTIVO')}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-3 transition ${
                      method === 'EFECTIVO'
                        ? 'bg-[#34d399]/15 border-[#34d399] text-[#6ee7b7] font-black shadow-sm'
                        : 'bg-[#0b1220] border-white/10 text-slate-400 hover:bg-white/5 font-bold'
                    }`}
                  >
                    <Banknote className="h-6 w-6" />
                    <span className="text-xs">Efectivo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMethod('QR')}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-3 transition ${
                      method === 'QR'
                        ? 'bg-[#7c5cff]/20 border-[#7c5cff] text-[#a78bfa] font-black shadow-sm'
                        : 'bg-[#0b1220] border-white/10 text-slate-400 hover:bg-white/5 font-bold'
                    }`}
                  >
                    <QrCode className="h-6 w-6" />
                    <span className="text-xs">Código QR</span>
                  </button>
                </div>
              </div>

              {/* Monto a Cobrar (MANUAL) */}
              <div>
                <label className="mb-1 block text-xs font-black uppercase text-slate-300">
                  Monto a Cobrar (Bs.) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-500">Bs</span>
                  <input
                    type="number"
                    step="0.50"
                    min="0.50"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      if (method === 'EFECTIVO') {
                        setAmountReceived(e.target.value);
                      }
                    }}
                    className="w-full rounded-xl border border-white/15 bg-[#0b1220] py-2.5 pl-10 pr-3 text-lg font-black text-[#34d399] outline-none focus:border-[#34d399] focus:ring-2 focus:ring-[#34d399]/25"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Ingresa manualmente el total a cobrar por el tiempo y/o consumos.
                </p>
              </div>

              {/* DETALLE SEGÚN MÉTODO */}
              {method === 'EFECTIVO' ? (
                <div className="space-y-3 rounded-xl border border-white/10 bg-[#0b1220] p-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      Efectivo Recibido del Cliente (Bs.) *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-500">Bs</span>
                      <input
                        type="number"
                        step="0.50"
                        min={parseFloat(amount) || 0}
                        required
                        value={amountReceived}
                        onChange={(e) => setAmountReceived(e.target.value)}
                        className="w-full rounded-xl border border-white/10 bg-[#111a2e] py-2 pl-10 pr-3 text-sm font-black text-white outline-none focus:border-[#34d399]"
                      />
                    </div>
                  </div>

                  {/* Botones rápidos de billetes */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="mr-1 self-center text-[10px] font-bold text-slate-500">Rápido:</span>
                    <button
                      type="button"
                      onClick={() => setAmountReceived(amount)}
                      className="rounded-lg border border-white/10 bg-[#111a2e] px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/10"
                    >
                      Exacto
                    </button>
                    {[5, 10, 20, 50, 100].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => handleQuickCash(val)}
                        className="rounded-lg border border-white/10 bg-[#111a2e] px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/10"
                      >
                        +{val}
                      </button>
                    ))}
                  </div>

                  {/* Cambio / Vuelto Calculado */}
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <span className="text-xs font-black uppercase text-slate-300">
                      Cambio / Vuelto a Entregar:
                    </span>
                    <span className="text-base font-black text-[#6ee7b7]">
                      Bs {change.toFixed(2)}
                    </span>
                  </div>
                </div>
              ) : (
                /* Cobro por QR */
                <div className="space-y-2 rounded-xl border border-[#7c5cff]/25 bg-[#7c5cff]/10 p-4 text-center">
                  <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-xl border border-white/10 bg-white shadow-sm">
                    <QrCode className="h-14 w-14 text-slate-800" />
                  </div>
                  <p className="text-xs font-bold text-slate-200">
                    Muestra el QR del mostrador por Bs {parseFloat(amount || '0').toFixed(2)}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Una vez verificado el pago en la app del banco, pulsa &quot;Confirmar Cobro&quot;.
                  </p>
                </div>
              )}

              {/* Notas opcionales */}
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-400">
                  Notas / Observación (Opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Tiempo + 1 frappe adicional..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff]"
                />
              </div>

              {/* Botón de Confirmación */}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-1/3 rounded-xl border border-white/10 py-3 text-xs font-bold text-slate-300 transition hover:bg-white/5"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-2/3 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] py-3 text-xs font-black text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    'Procesando...'
                  ) : (
                    <>
                      <Check className="h-4 w-4" strokeWidth={3} />
                      Confirmar Cobro (Bs {parseFloat(amount || '0').toFixed(2)})
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
