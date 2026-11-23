import { Minus, Plus } from 'lucide-react';
export function ControlCantidad({
  label,
  value,
  remaining,
  isConfirming,
  onChange,
}: {
  label: string;
  value: number;
  remaining: number;
  isConfirming: boolean;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-black/15 px-2 py-1.5">
      <span className="text-[10px] font-bold text-slate-300">{label}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={value <= 0 || isConfirming}
          onClick={(event) => { event.stopPropagation(); onChange(value - 1); }}
          className="flex h-5 w-5 items-center justify-center rounded-md bg-white/8 text-slate-300 transition hover:bg-white/15 disabled:opacity-30"
          aria-label={`Restar ${label.toLowerCase()} seleccionados`}
        >
          <Minus className="h-3 w-3" />
        </button>
        <span className="min-w-9 text-center text-[11px] font-black text-white">{value} / {remaining}</span>
        <button
          type="button"
          disabled={value >= remaining || isConfirming}
          onClick={(event) => { event.stopPropagation(); onChange(value + 1); }}
          className="flex h-5 w-5 items-center justify-center rounded-md bg-white/8 text-slate-300 transition hover:bg-white/15 disabled:opacity-30"
          aria-label={`Sumar ${label.toLowerCase()} seleccionados`}
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
