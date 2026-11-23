import { useState } from 'react';
import { X } from 'lucide-react';
import { ImportesPorMedio, getBalanceError, getCashDistribution, getDistributionError, useCashDistribution } from './importes-por-medio';
import type { CashDistribution } from './importes-por-medio';
import type { ShiftPaymentItem } from './tipos-cobro';

interface Props {
  pago: ShiftPaymentItem;
  availableCash: number;
  availableQr: number;
  isCorrectingPaymentMethod: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (distribution: CashDistribution) => void;
}

export function ModalCorregirMedioPago({ pago, availableCash, availableQr, isCorrectingPaymentMethod, error, onClose, onConfirm }: Props) {
  const original = getCashDistribution(pago);
  const { method, cash, qr, distribution, changeMethod, changeAmount } = useCashDistribution(original);
  const [validationError, setValidationError] = useState('');

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const problem = getDistributionError(distribution, original.amount) || getBalanceError(availableCash, availableQr,
      distribution.amountCash - original.amountCash, distribution.amountQr - original.amountQr);
    setValidationError(problem);
    if (!problem) onConfirm(distribution);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/80 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-corregir-cobro"
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#121a2e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 id="titulo-corregir-cobro" className="text-sm font-black text-white">Corregir cobro</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">Importe registrado · Bs {original.amount.toFixed(2)}</p>
          </div>
          <button type="button" disabled={isCorrectingPaymentMethod} onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-50" aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-5">
          <ImportesPorMedio method={method} cash={cash} qr={qr} availableCash={availableCash} availableQr={availableQr} minimum={0}
            total={distribution.amount} expectedTotal={original.amount}
            onMethodChange={(value) => { setValidationError(''); changeMethod(value); }}
            onAmountChange={(medium, value) => { setValidationError(''); changeAmount(medium, value); }} />
          <p className="text-[11px] text-slate-400">La validación de saldo toma en cuenta el cobro original.</p>
          {(validationError || error) && <p role="alert" className="text-xs font-bold text-rose-300">{validationError || error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onClose} disabled={isCorrectingPaymentMethod}
              className="rounded-xl border border-white/10 py-2.5 text-xs font-bold text-slate-300">Cancelar</button>
            <button type="submit" disabled={isCorrectingPaymentMethod}
              className="rounded-xl bg-violet-600 py-2.5 text-xs font-bold text-white disabled:opacity-50">
              {isCorrectingPaymentMethod ? 'Guardando…' : 'Guardar corrección'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
