'use client';

import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Banknote, QrCode, X } from 'lucide-react';
import { getErrorMessage } from '@/lib/errors';

interface MovementModalProps {
  shiftId: string;
  availableCash: number;
  availableQr: number;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  apiFetch: <T = unknown>(endpoint: string, options?: RequestInit) => Promise<T>;
}

export function MovementModal({
  shiftId,
  availableCash,
  availableQr,
  isOpen,
  onClose,
  onSuccess,
  apiFetch,
}: MovementModalProps) {
  const [type, setType] = useState<'EGRESO' | 'INGRESO'>('EGRESO');
  const [method, setMethod] = useState<'EFECTIVO' | 'QR'>('EFECTIVO');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Por favor ingresa un monto válido mayor a 0');
      return;
    }

    if (!reason.trim()) {
      setError('El concepto o motivo del movimiento es obligatorio');
      return;
    }

    if (!Number.isInteger(parsedAmount * 100)) {
      setError('El monto debe tener como máximo dos decimales');
      return;
    }

    const available = method === 'QR' ? availableQr : availableCash;
    if (type === 'EGRESO' && parsedAmount > available) {
      setError(`El egreso supera el saldo disponible en ${method === 'QR' ? 'QR' : 'efectivo'}: Bs ${available.toFixed(2)}`);
      return;
    }

    try {
      setIsSubmitting(true);
      await apiFetch(`/cash/${shiftId}/movements`, {
        method: 'POST',
        body: JSON.stringify({
          type,
          method,
          amount: parsedAmount,
          reason: reason.trim(),
        }),
      });
      onSuccess();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Error al registrar el movimiento'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/70 backdrop-blur-sm p-4 animate-fade-in">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-black text-white">
              {type === 'EGRESO' ? (
                <>
                  <ArrowUpRight className="h-5 w-5 text-[#fda4af]" />
                  Registrar Gasto / Egreso
                </>
              ) : (
                <>
                  <ArrowDownRight className="h-5 w-5 text-[#6ee7b7]" />
                  Registrar Ingreso Extra
                </>
              )}
            </h3>
            <p className="text-xs text-slate-400">
              Registro de ingresos y egresos durante el turno
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-lg text-slate-400 transition hover:bg-white/8 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#fb7185]/35 bg-[#F86A7B]/10 p-3 text-xs font-bold text-[#fda4af]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Selector de Tipo */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-300">
              Tipo de Movimiento
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('EGRESO')}
                className={`py-2 text-xs font-black rounded-xl border transition ${
                  type === 'EGRESO'
                    ? 'bg-[#F86A7B]/15 border-[#fb7185]/50 text-[#fda4af] shadow-sm'
                    : 'bg-[#0b1220] border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                (-) Gasto / Egreso
              </button>
              <button
                type="button"
                onClick={() => setType('INGRESO')}
                className={`py-2 text-xs font-black rounded-xl border transition ${
                  type === 'INGRESO'
                    ? 'bg-[#058148]/20 border-[#34d399]/50 text-[#6ee7b7] shadow-sm'
                    : 'bg-[#0b1220] border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                (+) Ingreso Extra
              </button>
            </div>
          </div>

          {/* Selector de Medio (EFEC / QR) */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-300">
              Medio de Pago
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMethod('EFECTIVO')}
                className={`inline-flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-xl border transition ${
                  method === 'EFECTIVO'
                    ? 'bg-[#0387C0]/20 border-[#38bdf8]/50 text-[#7dd3fc]'
                    : 'bg-[#0b1220] border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                <Banknote className="h-4 w-4" />
                Efectivo (EFEC)
              </button>
              <button
                type="button"
                onClick={() => setMethod('QR')}
                className={`inline-flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-xl border transition ${
                  method === 'QR'
                    ? 'bg-[#0387C0]/20 border-[#38bdf8]/50 text-[#7dd3fc]'
                    : 'bg-[#0b1220] border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                <QrCode className="h-4 w-4" />
                QR / Banco
              </button>
            </div>
          </div>

          {/* Monto */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">
              Monto (Bs.) *
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-500">
                Bs
              </span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-3 text-sm font-black text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#38bdf8]/20 bg-[#0387C0]/8 px-3 py-2 text-[11px] text-slate-300">
            Saldo disponible en {method === 'QR' ? 'QR' : 'efectivo'}:{' '}
            <strong className="text-[#7dd3fc]">Bs {(method === 'QR' ? availableQr : availableCash).toFixed(2)}</strong>
          </div>

          {/* Motivo / Concepto */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">
              Concepto / Motivo *
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Compra de azúcar, insumos de limpieza, cambio..."
              className="w-full rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-1/2 rounded-xl border border-white/10 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/5"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-1/2 rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] py-2.5 text-xs font-black text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando...' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
