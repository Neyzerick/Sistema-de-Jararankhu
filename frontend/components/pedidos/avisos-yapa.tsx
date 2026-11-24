import { Sparkles } from 'lucide-react';

export function AvisosYapa({ porPedir, porEntregar }: { porPedir: number; porEntregar: number }) {
  if (!porPedir && !porEntregar) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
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
