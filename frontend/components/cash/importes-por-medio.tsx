import { useState } from 'react';
import { Banknote, QrCode } from 'lucide-react';

export type CashMethod = 'EFECTIVO' | 'QR' | 'MIXTO';

export type CashDistribution = { method: CashMethod; amount: number; amountCash: number; amountQr: number };

type SavedDistribution = {
  method?: string;
  amount: number;
  amountCash?: number | null;
  amountQr?: number | null;
};

export function getCashDistribution(record: SavedDistribution): CashDistribution {
  const method = record.method === 'MIXTO' ? 'MIXTO' : record.method === 'QR' ? 'QR' : 'EFECTIVO';
  return {
    method,
    amount: Number(record.amount),
    amountCash: method === 'MIXTO' ? Number(record.amountCash ?? 0) : method === 'EFECTIVO' ? Number(record.amount) : 0,
    amountQr: method === 'MIXTO' ? Number(record.amountQr ?? 0) : method === 'QR' ? Number(record.amount) : 0,
  };
}

type Medium = 'cash' | 'qr';

export function useCashDistribution(original?: CashDistribution) {
  const [method, changeMethod] = useState<CashMethod>(original?.method ?? 'EFECTIVO');
  const [cashDraft, setCash] = useState(original && original.method !== 'QR' ? original.amountCash.toFixed(2) : '');
  const [qrDraft, setQr] = useState(original && original.method !== 'EFECTIVO' ? original.amountQr.toFixed(2) : '');
  const cash = original && method === 'EFECTIVO' ? original.amount.toFixed(2) : cashDraft;
  const qr = original && method === 'QR' ? original.amount.toFixed(2) : qrDraft;

  const amountCash = method === 'QR' ? 0 : Number(cash);
  const amountQr = method === 'EFECTIVO' ? 0 : Number(qr);
  const distribution: CashDistribution = {
    method, amountCash, amountQr, amount: Number((amountCash + amountQr).toFixed(2)),
  };

  function changeAmount(medium: Medium, value: string) {
    if (medium === 'cash') setCash(value);
    else setQr(value);
  }

  return { method, cash, qr, distribution, changeMethod, changeAmount };
}

export function getDistributionError({ method, amount, amountCash, amountQr }: CashDistribution, expectedTotal?: number) {
  if (!Number.isFinite(amount) || amount > 1000000) {
    return 'El total debe ser un importe válido de hasta Bs 1.000.000.';
  }
  if (method === 'MIXTO' && (amountCash <= 0 || amountQr <= 0)) {
    return 'Ingresa un importe mayor a cero en Efectivo y en QR.';
  }
  if (expectedTotal !== undefined && amount !== expectedTotal) {
    return `El total de la corrección debe ser Bs ${expectedTotal.toFixed(2)}.`;
  }
  return '';
}

export function getBalanceError(availableCash: number, availableQr: number, cashDelta: number, qrDelta: number) {
  if (Math.round(cashDelta * 100) < Math.min(0, -Math.round(availableCash * 100))) {
    return 'La operación supera el saldo disponible en efectivo.';
  }
  if (Math.round(qrDelta * 100) < Math.min(0, -Math.round(availableQr * 100))) {
    return 'La operación supera el saldo disponible en QR.';
  }
  return '';
}

interface Props {
  method: CashMethod;
  cash: string;
  qr: string;
  availableCash: number;
  availableQr: number;
  minimum: number;
  total: number;
  expectedTotal?: number;
  onMethodChange: (method: CashMethod) => void;
  onAmountChange: (medium: Medium, value: string) => void;
}

const methods: Array<{ value: CashMethod; label: string }> = [
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'QR', label: 'QR' },
  { value: 'MIXTO', label: 'Mixto' },
];

export function ImportesPorMedio({ method, cash, qr, availableCash, availableQr, minimum, total, expectedTotal, onMethodChange, onAmountChange }: Props) {
  const fields = [
    { medium: 'cash', label: 'Efectivo (Bs.)', icon: Banknote, value: cash, balance: availableCash,
      border: 'border-emerald-400/20', text: 'text-emerald-200', shown: method !== 'QR' },
    { medium: 'qr', label: 'Código QR (Bs.)', icon: QrCode, value: qr, balance: availableQr,
      border: 'border-violet-400/20', text: 'text-violet-200', shown: method !== 'EFECTIVO' },
  ] as const;

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs font-bold text-slate-300">Medio de pago</legend>
      <div className="grid grid-cols-3 gap-2">
        {methods.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={method === value} onClick={() => onMethodChange(value)}
            className={`rounded-xl border px-2 py-2 text-xs font-bold ${method === value
              ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
              : 'border-white/10 bg-[#0b1220] text-slate-300 hover:bg-white/5'}`}>
            {label}
          </button>
        ))}
      </div>
      <div className={`grid gap-2 ${method === 'MIXTO' ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {fields.filter((field) => field.shown).map(({ medium, label, icon: Icon, value, balance, border, text }) => (
          <div key={medium} className={`min-w-0 space-y-1.5 rounded-xl border bg-[#10192c] p-2.5 ${border}`}>
            <label className="block space-y-1">
              <span className={`flex items-center gap-1 text-[10px] font-bold uppercase ${text}`}>
                <Icon aria-hidden="true" className="size-3 shrink-0" /> {label}
              </span>
              <input type="number" step="0.01" min={method === 'MIXTO' ? 0.01 : minimum} max="1000000"
                inputMode="decimal" placeholder="0.00" required readOnly={expectedTotal !== undefined && method !== 'MIXTO'}
                value={value} onChange={(e) => onAmountChange(medium, e.target.value)}
                className="w-full min-w-0 rounded-lg border border-white/15 bg-[#172138] p-2 text-sm font-black text-white outline-none focus:border-sky-400" />
            </label>
            <p className="text-[10px] text-slate-300">
              Disponible <strong className={text}>Bs {balance.toFixed(2)}</strong>
            </p>
          </div>
        ))}
      </div>
      {method === 'MIXTO' && (
        <div role="status" className="space-y-1 rounded-lg border border-white/10 bg-[#0b1220] px-3 py-2">
          <div className="flex justify-between gap-2 text-xs font-bold text-slate-200">
            <span>Total ingresado</span>
            <strong>Bs {Number.isFinite(total) ? total.toFixed(2) : '—'}</strong>
          </div>
          {expectedTotal !== undefined && total !== expectedTotal && (
            <p className="text-[11px] text-amber-200">Debe sumar Bs {expectedTotal.toFixed(2)}.</p>
          )}
        </div>
      )}
    </fieldset>
  );
}
