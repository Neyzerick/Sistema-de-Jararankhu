'use client';

import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, X } from 'lucide-react';
import { getErrorMessage } from '@/lib/errors';
import { ImportesPorMedio, getBalanceError, getCashDistribution, getDistributionError, useCashDistribution } from './importes-por-medio';
import type { CashMethod } from './importes-por-medio';

export interface EditableCashMovement {
  id: string;
  type: 'INGRESO' | 'EGRESO';
  method?: CashMethod;
  amountCash?: number | null;
  amountQr?: number | null;
  amount: number;
  reason: string;
}

interface MovementModalProps {
  shiftId: string;
  availableCash: number;
  availableQr: number;
  onClose: () => void;
  onSuccess: () => void;
  apiFetch: <T = unknown>(endpoint: string, options?: RequestInit) => Promise<T>;
  movementToEdit?: EditableCashMovement | null;
}

export function MovementModal({
  shiftId,
  availableCash,
  availableQr,
  onClose,
  onSuccess,
  apiFetch,
  movementToEdit = null,
}: MovementModalProps) {
  const original = getCashDistribution(movementToEdit ?? { amount: 0 });
  const [type, setType] = useState<'EGRESO' | 'INGRESO'>(movementToEdit?.type ?? 'EGRESO');
  const { method, cash, qr, distribution, changeMethod, changeAmount } =
    useCashDistribution(movementToEdit ? original : undefined);
  const [reason, setReason] = useState(movementToEdit?.reason ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(movementToEdit);
  const direction = type === 'EGRESO' ? -1 : 1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!Number.isFinite(distribution.amount) || distribution.amount <= 0) {
      setError('Por favor ingresa un monto válido mayor a 0');
      return;
    }

    if (!isEditing && !reason.trim()) {
      setError('El concepto o motivo del movimiento es obligatorio');
      return;
    }

    const validationError = getDistributionError(distribution, isEditing ? original.amount : undefined) || getBalanceError(availableCash, availableQr,
      direction * (distribution.amountCash - original.amountCash), direction * (distribution.amountQr - original.amountQr));
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setIsSubmitting(true);
      await apiFetch(
        isEditing
          ? `/cash/${shiftId}/movements/${movementToEdit!.id}`
          : `/cash/${shiftId}/movements`,
        {
          method: isEditing ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...distribution,
            ...(!isEditing ? { type, reason: reason.trim() } : {}),
          }),
        },
      );
      onSuccess();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, isEditing ? 'Error al corregir el movimiento' : 'Error al registrar el movimiento'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/70 backdrop-blur-sm p-4 animate-fade-in">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-black text-white">
              {type === 'EGRESO' ? (
                <>
                  <ArrowUpRight className="h-5 w-5 text-[#fda4af]" />
                  {isEditing ? 'Corregir Gasto / Egreso' : 'Registrar Gasto / Egreso'}
                </>
              ) : (
                <>
                  <ArrowDownRight className="h-5 w-5 text-[#6ee7b7]" />
                  {isEditing ? 'Corregir Ingreso Extra' : 'Registrar Ingreso Extra'}
                </>
              )}
            </h3>
            <p className="text-xs text-slate-400">
              {isEditing
                ? 'Corrige monto o medio mientras el turno siga abierto.'
                : 'Registro de ingresos y egresos durante el turno'}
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
          {!isEditing ? <div>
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
          </div> : (
            <div className="rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2.5 text-xs text-slate-300">
              Tipo: <strong className={type === 'EGRESO' ? 'text-[#fda4af]' : 'text-[#6ee7b7]'}>{type}</strong>
              <span className="ml-2 text-slate-500">El tipo no se modifica en una corrección.</span>
            </div>
          )}

          <ImportesPorMedio
            method={method} cash={cash} qr={qr} availableCash={availableCash} availableQr={availableQr} minimum={0.01}
            total={distribution.amount} expectedTotal={isEditing ? original.amount : undefined}
            onMethodChange={(value) => { setError(null); changeMethod(value); }}
            onAmountChange={(medium, value) => { setError(null); changeAmount(medium, value); }}
          />
          {isEditing && <p className="text-[11px] text-slate-400">La validación de saldo toma en cuenta el movimiento original.</p>}

          {/* Motivo / Concepto */}
          {!isEditing ? <div>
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
          </div> : (
            <div className="rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2.5 text-xs text-slate-300">
              <span className="block text-[10px] font-black uppercase tracking-wider text-slate-500">Concepto sin modificar</span>
              <span className="mt-1 block font-bold text-white">{reason}</span>
            </div>
          )}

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
              {isSubmitting ? 'Guardando...' : isEditing ? 'Guardar corrección' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
