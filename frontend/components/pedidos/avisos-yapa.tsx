import { CheckCircle2, Sparkles } from 'lucide-react';

export function AvisosYapa({ porPedir, pedidas, porEntregar, mostrarCompletadas = false }: {
  porPedir: number;
  pedidas: number;
  porEntregar: number;
  mostrarCompletadas?: boolean;
}) {
  const completadas = mostrarCompletadas && porPedir === 0 && pedidas > 0;
  if (!porPedir && !porEntregar && !completadas) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {completadas && (
        <div className="flex w-full items-center gap-2 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-1.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <p className="text-xs font-black text-emerald-300">
            Todas las yapitas pedidas ({pedidas}/{pedidas})
          </p>
        </div>
      )}
      {porPedir > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full border border-menu-yapa/25 bg-menu-yapa/10 px-2 py-1 text-[10px] font-bold text-menu-yapa">
          <Sparkles aria-hidden="true" className="size-3" />
          {porPedir === 1 ? 'Falta Yapa' : `Faltan ${porPedir} Yapitas`}
        </span>
      )}
      {porEntregar > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full border border-menu-yapa/25 bg-menu-yapa/10 px-2 py-1 text-[10px] font-bold text-menu-yapa">
          <Sparkles aria-hidden="true" className="size-3" />
          {porEntregar === 1 ? 'Yapa por entregar' : `${porEntregar} Yapitas por entregar`}
        </span>
      )}
    </div>
  );
}
