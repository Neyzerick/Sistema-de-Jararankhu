import { useState } from 'react';
import { Banknote, QrCode } from 'lucide-react';

export type MedioPago = 'EFECTIVO' | 'QR' | 'MIXTO';

export type DistribucionImportes = { method: MedioPago; amount: number; amountCash: number; amountQr: number };

type DistribucionGuardada = {
  method?: string;
  amount: number;
  amountCash?: number | null;
  amountQr?: number | null;
};

export function obtenerDistribucionImportes(registro: DistribucionGuardada): DistribucionImportes {
  const metodo = registro.method === 'MIXTO' ? 'MIXTO' : registro.method === 'QR' ? 'QR' : 'EFECTIVO';
  return {
    method: metodo,
    amount: Number(registro.amount),
    amountCash: metodo === 'MIXTO' ? Number(registro.amountCash ?? 0) : metodo === 'EFECTIVO' ? Number(registro.amount) : 0,
    amountQr: metodo === 'MIXTO' ? Number(registro.amountQr ?? 0) : metodo === 'QR' ? Number(registro.amount) : 0,
  };
}

type Medio = 'cash' | 'qr';

export function useDistribucionImportes(original?: DistribucionImportes) {
  const [metodo, cambiarMetodo] = useState<MedioPago>(original?.method ?? 'EFECTIVO');
  const [borradorEfectivo, establecerEfectivo] = useState(original && original.method !== 'QR' ? original.amountCash.toFixed(2) : '');
  const [borradorQr, establecerQr] = useState(original && original.method !== 'EFECTIVO' ? original.amountQr.toFixed(2) : '');
  const efectivo = original && metodo === 'EFECTIVO' ? original.amount.toFixed(2) : borradorEfectivo;
  const qr = original && metodo === 'QR' ? original.amount.toFixed(2) : borradorQr;

  const importeEfectivo = metodo === 'QR' ? 0 : Number(efectivo);
  const importeQr = metodo === 'EFECTIVO' ? 0 : Number(qr);
  const distribucion: DistribucionImportes = {
    method: metodo, amountCash: importeEfectivo, amountQr: importeQr, amount: Number((importeEfectivo + importeQr).toFixed(2)),
  };

  function cambiarImporte(medio: Medio, valor: string) {
    if (medio === 'cash') establecerEfectivo(valor);
    else establecerQr(valor);
  }

  return { metodo, efectivo, qr, distribucion, cambiarMetodo, cambiarImporte };
}

export function validarDistribucionImportes({ method: metodo, amount: importe, amountCash: importeEfectivo, amountQr: importeQr }: DistribucionImportes, totalEsperado?: number) {
  if (!Number.isFinite(importe) || importe > 1000000) {
    return 'El total debe ser un importe válido de hasta Bs 1.000.000.';
  }
  if (metodo === 'MIXTO' && (importeEfectivo <= 0 || importeQr <= 0)) {
    return 'Ingresa un importe mayor a cero en Efectivo y en QR.';
  }
  if (totalEsperado !== undefined && importe !== totalEsperado) {
    return `El total de la corrección debe ser Bs ${totalEsperado.toFixed(2)}.`;
  }
  return '';
}

export function obtenerErrorSaldo(efectivoDisponible: number, qrDisponible: number, variacionEfectivo: number, variacionQr: number) {
  if (Math.round(variacionEfectivo * 100) < Math.min(0, -Math.round(efectivoDisponible * 100))) {
    return 'La operación supera el saldo disponible en efectivo.';
  }
  if (Math.round(variacionQr * 100) < Math.min(0, -Math.round(qrDisponible * 100))) {
    return 'La operación supera el saldo disponible en QR.';
  }
  return '';
}

interface PropiedadesImportesPorMedio {
  metodo: MedioPago;
  efectivo: string;
  qr: string;
  efectivoDisponible: number;
  qrDisponible: number;
  minimo: number;
  total: number;
  totalEsperado?: number;
  alCambiarMedio: (metodo: MedioPago) => void;
  alCambiarImporte: (medio: Medio, valor: string) => void;
}

const metodos: Array<{ value: MedioPago; label: string }> = [
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'QR', label: 'QR' },
  { value: 'MIXTO', label: 'Mixto' },
];

export function ImportesPorMedio({ metodo, efectivo, qr, efectivoDisponible, qrDisponible, minimo, total, totalEsperado, alCambiarMedio, alCambiarImporte }: PropiedadesImportesPorMedio) {
  const campos = [
    { medium: 'cash', label: 'Efectivo (Bs.)', icon: Banknote, value: efectivo, balance: efectivoDisponible,
      border: 'border-emerald-400/20', text: 'text-emerald-200', shown: metodo !== 'QR' },
    { medium: 'qr', label: 'Código QR (Bs.)', icon: QrCode, value: qr, balance: qrDisponible,
      border: 'border-violet-400/20', text: 'text-violet-200', shown: metodo !== 'EFECTIVO' },
  ] as const;

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs font-bold text-slate-300">Medio de pago</legend>
      <div className="grid grid-cols-3 gap-2">
        {metodos.map(({ value: valor, label: etiqueta }) => (
          <button key={valor} type="button" aria-pressed={metodo === valor} onClick={() => alCambiarMedio(valor)}
            className={`rounded-xl border px-2 py-2 text-xs font-bold ${metodo === valor
              ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
              : 'border-white/10 bg-[#0b1220] text-slate-300 hover:bg-white/5'}`}>
            {etiqueta}
          </button>
        ))}
      </div>
      <div className={`grid gap-2 ${metodo === 'MIXTO' ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {campos.filter((campo) => campo.shown).map(({ medium: medio, label: etiqueta, icon: IconoComponente, value: valor, balance: saldo, border: borde, text: texto }) => (
          <div key={medio} className={`min-w-0 space-y-1.5 rounded-xl border bg-[#10192c] p-2.5 ${borde}`}>
            <label className="block space-y-1">
              <span className={`flex items-center gap-1 text-[10px] font-bold uppercase ${texto}`}>
                <IconoComponente aria-hidden="true" className="size-3 shrink-0" /> {etiqueta}
              </span>
              <input type="number" step="0.01" min={metodo === 'MIXTO' ? 0.01 : minimo} max="1000000"
                inputMode="decimal" placeholder="0.00" required readOnly={totalEsperado !== undefined && metodo !== 'MIXTO'}
                value={valor} onChange={(e) => alCambiarImporte(medio, e.target.value)}
                className="w-full min-w-0 rounded-lg border border-white/15 bg-[#172138] p-2 text-sm font-black text-white outline-none focus:border-sky-400" />
            </label>
            <p className="text-[10px] text-slate-300">
              Disponible <strong className={texto}>Bs {saldo.toFixed(2)}</strong>
            </p>
          </div>
        ))}
      </div>
      {metodo === 'MIXTO' && (
        <div role="status" className="space-y-1 rounded-lg border border-white/10 bg-[#0b1220] px-3 py-2">
          <div className="flex justify-between gap-2 text-xs font-bold text-slate-200">
            <span>Total ingresado</span>
            <strong>Bs {Number.isFinite(total) ? total.toFixed(2) : '—'}</strong>
          </div>
          {totalEsperado !== undefined && total !== totalEsperado && (
            <p className="text-[11px] text-amber-200">Debe sumar Bs {totalEsperado.toFixed(2)}.</p>
          )}
        </div>
      )}
    </fieldset>
  );
}
