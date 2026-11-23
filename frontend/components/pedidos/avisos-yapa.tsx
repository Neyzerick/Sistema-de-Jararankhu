import { Sparkles } from 'lucide-react';

export function AvisosYapa({ toOrder, toDeliver }: { toOrder: number; toDeliver: number }) {
  if (!toOrder && !toDeliver) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {toOrder > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full border border-menu-yapa/25 bg-menu-yapa/10 px-2 py-1 text-[10px] font-bold text-menu-yapa">
          <Sparkles aria-hidden="true" className="size-3" />
          {toOrder === 1 ? 'Falta Yapa' : `Faltan ${toOrder} Yapitas`}
        </span>
      )}
      {toDeliver > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full border border-menu-yapa/25 bg-menu-yapa/10 px-2 py-1 text-[10px] font-bold text-menu-yapa">
          <Sparkles aria-hidden="true" className="size-3" />
          {toDeliver === 1 ? 'Yapa por entregar' : `${toDeliver} Yapitas por entregar`}
        </span>
      )}
    </div>
  );
}
