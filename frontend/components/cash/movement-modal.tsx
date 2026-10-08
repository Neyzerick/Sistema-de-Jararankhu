'use client';

import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Banknote, QrCode, X } from 'lucide-react';

interface MovementModalProps {
  shiftId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  apiFetch: <T = any>(endpoint: string, options?: RequestInit) => Promise<T>;
}

export function MovementModal({
  shiftId,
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
    } catch (err: any) {
      setError(err.message || 'Error al registrar el movimiento');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-black text-[#1C2627]">
              {type === 'EGRESO' ? (
                <>
                  <ArrowUpRight className="h-5 w-5 text-rose-500" />
                  Registrar Gasto / Egreso
                </>
              ) : (
                <>
                  <ArrowDownRight className="h-5 w-5 text-emerald-500" />
                  Registrar Ingreso Extra
                </>
              )}
            </h3>
            <p className="text-xs text-slate-500">
              Movimiento de caja chica durante el turno
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-lg p-1 rounded-lg hover:bg-slate-100 transition"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-600 font-bold border border-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Selector de Tipo */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Tipo de Movimiento
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('EGRESO')}
                className={`py-2 text-xs font-black rounded-xl border transition ${
                  type === 'EGRESO'
                    ? 'bg-rose-50 border-rose-400 text-rose-700 shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                }`}
              >
                (-) Gasto / Egreso
              </button>
              <button
                type="button"
                onClick={() => setType('INGRESO')}
                className={`py-2 text-xs font-black rounded-xl border transition ${
                  type === 'INGRESO'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-700 shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                }`}
              >
                (+) Ingreso Extra
              </button>
            </div>
          </div>

          {/* Selector de Medio (EFEC / QR) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Medio de Pago
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMethod('EFECTIVO')}
                className={`inline-flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-xl border transition ${
                  method === 'EFECTIVO'
                    ? 'bg-[#086CA2]/10 border-[#086CA2] text-[#086CA2]'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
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
                    ? 'bg-[#086CA2]/10 border-[#086CA2] text-[#086CA2]'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <QrCode className="h-4 w-4" />
                QR / Banco
              </button>
            </div>
          </div>

          {/* Monto */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Monto (Bs.) *
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">
                Bs
              </span>
              <input
                type="number"
                step="0.10"
                min="0.10"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm font-black text-[#1C2627] focus:border-[#086CA2] focus:outline-none focus:ring-1 focus:ring-[#086CA2]"
              />
            </div>
          </div>

          {/* Motivo / Concepto */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Concepto / Motivo *
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Compra de azúcar, insumos de limpieza, cambio..."
              className="w-full rounded-xl border border-slate-300 py-2 px-3 text-xs text-[#1C2627] focus:border-[#086CA2] focus:outline-none focus:ring-1 focus:ring-[#086CA2]"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-1/2 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-1/2 rounded-xl bg-[#1C2627] py-2.5 text-xs font-black text-white hover:bg-black transition disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando...' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
