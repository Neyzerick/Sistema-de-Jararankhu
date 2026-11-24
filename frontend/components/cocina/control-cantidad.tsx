import { Minus, Plus } from 'lucide-react';
export function ControlCantidad({
  etiqueta,
  valor,
  restante,
  confirmacionEnCurso,
  alCambiar,
}: {
  etiqueta: string;
  valor: number;
  restante: number;
  confirmacionEnCurso: boolean;
  alCambiar: (siguiente: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-black/15 px-2 py-1.5">
      <span className="text-[10px] font-bold text-slate-300">{etiqueta}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={valor <= 0 || confirmacionEnCurso}
          onClick={(evento) => { evento.stopPropagation(); alCambiar(valor - 1); }}
          className="flex h-5 w-5 items-center justify-center rounded-md bg-white/8 text-slate-300 transition hover:bg-white/15 disabled:opacity-30"
          aria-label={`Restar ${etiqueta.toLowerCase()} seleccionados`}
        >
          <Minus className="h-3 w-3" />
        </button>
        <span className="min-w-9 text-center text-[11px] font-black text-white">{valor} / {restante}</span>
        <button
          type="button"
          disabled={valor >= restante || confirmacionEnCurso}
          onClick={(evento) => { evento.stopPropagation(); alCambiar(valor + 1); }}
          className="flex h-5 w-5 items-center justify-center rounded-md bg-white/8 text-slate-300 transition hover:bg-white/15 disabled:opacity-30"
          aria-label={`Sumar ${etiqueta.toLowerCase()} seleccionados`}
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
