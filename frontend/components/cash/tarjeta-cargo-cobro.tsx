import { Minus, Plus } from 'lucide-react';

interface Props {
  name: string;
  label: string;
  pending: number;
  selected: number;
  unitPrice: number;
  maxSelection?: number;
  onChange?: (quantity: number) => void;
  status?: string;
}

export function TarjetaCargoCobro({
  name, label, pending, selected, unitPrice, maxSelection = pending, onChange, status,
}: Props) {
  const multiple = pending > 1;
  const remaining = pending - selected;
  const subtotal = unitPrice * selected;
  const selectionStatus = multiple
    ? remaining > 0 ? `${remaining} pendiente${remaining === 1 ? '' : 's'}` : 'Todos seleccionados'
    : status;
  const controlClass = 'flex size-6 items-center justify-center rounded bg-white/8 text-slate-200 enabled:cursor-pointer enabled:hover:bg-white/15 disabled:opacity-35';

  return (
    <div className={`relative flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
      selected > 0 ? 'border-amber-500/40 bg-amber-500/10' : 'border-white/10 bg-white/4'
    }`}>
      {onChange && maxSelection > 0 && (
        <button
          type="button"
          aria-label={label}
          aria-pressed={selected > 0}
          onClick={() => onChange(selected > 0 ? 0 : maxSelection)}
          className="absolute inset-0 cursor-pointer rounded-xl hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-amber-400"
        />
      )}
      <div className="pointer-events-none relative min-w-0">
        <p className="break-words text-xs font-bold text-white">{name}</p>
        {selectionStatus && (
          <p className="mt-0.5 text-[11px] text-slate-300" aria-live="polite">{selectionStatus}</p>
        )}
      </div>
      <div className="pointer-events-none relative flex shrink-0 flex-col items-end gap-1">
        {multiple && (
          <div className="pointer-events-auto flex items-center gap-0.5 rounded-md border border-white/10 bg-[#0b1220] p-0.5">
            <button type="button" onClick={() => onChange?.(selected - 1)} disabled={!onChange || selected === 0}
              aria-label={`Quitar una unidad · ${label}`} className={controlClass}>
              <Minus aria-hidden="true" className="size-3" />
            </button>
            <span className="min-w-4 text-center text-xs font-bold tabular-nums text-white">{selected}</span>
            <button type="button" onClick={() => onChange?.(selected + 1)} disabled={!onChange || selected >= maxSelection}
              aria-label={`Sumar una unidad · ${label}`} className={controlClass}>
              <Plus aria-hidden="true" className="size-3" />
            </button>
          </div>
        )}
        <span className="pointer-events-none text-xs font-bold tabular-nums text-amber-200">
          Bs. {subtotal.toFixed(2)}
        </span>
      </div>
    </div>
  );
}
