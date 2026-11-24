import type { LucideIcon } from 'lucide-react';

interface OpcionFiltro<Valor extends string> {
  valor: Valor;
  etiqueta: string;
  IconoComponente?: LucideIcon;
  tono?: string;
}

export function OpcionesFiltro<Valor extends string>({ etiqueta, valor, opciones, alCambiar, expandir = false }: {
  etiqueta: string;
  valor: Valor;
  opciones: OpcionFiltro<Valor>[];
  alCambiar: (valor: Valor) => void;
  expandir?: boolean;
}) {
  return (
    <div role="group" aria-label={etiqueta}
      className="flex min-w-0 flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#09101c] p-1 text-xs">
      {opciones.map(({ valor: opcion, etiqueta, IconoComponente, tono }) => (
        <button key={opcion} type="button" aria-pressed={valor === opcion} onClick={() => alCambiar(opcion)}
          className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2 py-1 font-bold transition-colors ${expandir ? 'grow justify-center' : ''} ${valor === opcion
            ? tono ?? 'border-violet-400/50 bg-violet-500/35 text-white'
            : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'}`}>
          {IconoComponente && <IconoComponente aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />} {etiqueta}
        </button>
      ))}
    </div>
  );
}
