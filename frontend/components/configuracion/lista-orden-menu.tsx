import { ArrowDown, ArrowUp, GripVertical, Layers, Package } from 'lucide-react';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import type { CatalogProduct } from './editor-producto';
import { useArrastreMenu, type DestinoArrastre, type OrigenArrastre } from './arrastre-menu';

export type GrupoOrdenMenu = { category: string; label: string; items: CatalogProduct[] };

function reorder<T>(items: T[], from: number, to: number) {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function insertionIndex(from: number, to: number, side: DestinoArrastre['side']) {
  const slot = to + (side === 'after' ? 1 : 0);
  return from < slot ? slot - 1 : slot;
}

function FlechasOrden({ label, index, length, disabled, onMove }: {
  label: string;
  index: number;
  length: number;
  disabled: boolean;
  onMove: (index: number) => void;
}) {
  const className = 'rounded-lg p-2 text-slate-300 hover:bg-white/10 disabled:opacity-30';
  return (
    <div className="flex shrink-0">
      <button type="button" aria-label={`Subir ${label}`} disabled={disabled || index === 0}
        onClick={() => onMove(index - 1)} className={className}><ArrowUp className="h-4 w-4" /></button>
      <button type="button" aria-label={`Bajar ${label}`} disabled={disabled || index === length - 1}
        onClick={() => onMove(index + 1)} className={className}><ArrowDown className="h-4 w-4" /></button>
    </div>
  );
}

function PuntoDeInsercion({ side }: { side?: DestinoArrastre['side'] }) {
  if (!side) return null;
  return (
    <span aria-hidden="true" data-drop-position={side}
      className={`pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-violet-300 ring-2 ring-violet-500/30 ${side === 'before' ? '-top-1' : '-bottom-1'}`} />
  );
}

export function ListaOrdenMenu({ groups, disabled, onChange }: {
  groups: GrupoOrdenMenu[];
  disabled: boolean;
  onChange: (groups: GrupoOrdenMenu[]) => void;
}) {
  function moveCategory(from: number, to: number) {
    if (from !== to) onChange(reorder(groups, from, to));
  }

  function moveProduct(groupIndex: number, from: number, to: number) {
    if (from === to) return;
    const group = groups[groupIndex];
    const next = [...groups];
    next[groupIndex] = { ...group, items: reorder(group.items, from, to) };
    onChange(next);
  }

  function onDrop(source: OrigenArrastre, target: DestinoArrastre) {
    const groupIndex = groups.findIndex(({ category }) => category === source.category);
    if (groupIndex < 0 || disabled) return;
    if (source.kind === 'category') {
      const to = groups.findIndex(({ category }) => category === target.key);
      if (to >= 0) moveCategory(groupIndex, insertionIndex(groupIndex, to, target.side));
      return;
    }
    const items = groups[groupIndex].items;
    const from = items.findIndex(({ id }) => String(id) === source.key);
    const to = items.findIndex(({ id }) => String(id) === target.key);
    if (from >= 0 && to >= 0) moveProduct(groupIndex, from, insertionIndex(from, to, target.side));
  }

  const root = useRef<HTMLDivElement>(null);
  const floating = useRef<HTMLDivElement>(null);
  const drag = useArrastreMenu(root, floating, onDrop);
  const activeSource = drag.active?.source;

  function handle(source: OrigenArrastre, label = source.name) {
    return (
      <button type="button" aria-label={`Arrastrar ${label}`} disabled={disabled} tabIndex={-1}
        className="shrink-0 cursor-grab touch-none rounded-lg p-2 text-slate-300 hover:bg-white/10 active:cursor-grabbing disabled:opacity-40"
        onPointerDown={(event) => drag.start(event, source)}
        onPointerMove={drag.move}
        onPointerUp={(event) => drag.finish(event, true)}
        onPointerCancel={(event) => drag.finish(event, false)}
        onLostPointerCapture={(event) => drag.finish(event, false)}>
        <GripVertical aria-hidden="true" className="h-5 w-5" />
      </button>
    );
  }

  return (
    <div ref={root} className="space-y-4">
      {groups.map(({ category, label, items }, groupIndex) => {
        const categorySource: OrigenArrastre = { kind: 'category', key: category, category, name: label, detail: 'Categoría' };
        const categoryLifted = activeSource?.kind === 'category' && activeSource.key === category;
        const categorySide = activeSource?.kind === 'category' && drag.target?.key === category ? drag.target.side : undefined;
        return (
          <section key={category} aria-label={`Orden de ${label}`} data-order-category={category}
            className={`relative rounded-xl border bg-[#111a2e] transition-colors ${categoryLifted ? 'border-dashed border-violet-400/70' : 'border-white/10'}`}>
            <PuntoDeInsercion side={categorySide} />
            <header data-order-handle-row className="flex items-center gap-2 rounded-t-xl border-b border-white/10 bg-[#0d1527] p-2">
              {handle(categorySource, `categoría ${label}`)}
              <h4 className="min-w-0 flex-1 break-words text-sm font-bold text-sky-100">{label}</h4>
              <FlechasOrden label={`categoría ${label}`} index={groupIndex} length={groups.length}
                disabled={disabled || Boolean(activeSource)} onMove={(to) => moveCategory(groupIndex, to)} />
            </header>
            <ol className={`space-y-2 p-2 transition-opacity ${categoryLifted ? 'opacity-40' : ''}`}>
              {items.map((item, index) => {
                const key = String(item.id);
                const source: OrigenArrastre = { kind: 'product', key, category, name: item.name, detail: label, imageUrl: item.imageUrl };
                const lifted = activeSource?.kind === 'product' && activeSource.key === key;
                const side = activeSource?.kind === 'product' && drag.target?.key === key ? drag.target.side : undefined;
                return (
                  <li key={item.id} data-order-product={key} className="relative">
                    <PuntoDeInsercion side={side} />
                    <div data-order-handle-row className={`flex items-center gap-2 rounded-lg border bg-[#151f34] p-1.5 transition-transform ${lifted
                      ? 'border-dashed border-violet-400/70 opacity-40' : 'border-white/8'} ${side === 'before' ? 'translate-y-0.5' : side === 'after' ? '-translate-y-0.5' : ''}`}>
                      {handle(source)}
                      <div className="min-w-0 flex-1 break-words text-sm">
                        <p className="font-semibold text-white">{item.name}</p>
                        {!item.isAvailable && <p className="text-xs text-slate-400">Inactivo</p>}
                      </div>
                      <FlechasOrden label={item.name} index={index} length={items.length}
                        disabled={disabled || Boolean(activeSource)} onMove={(to) => moveProduct(groupIndex, index, to)} />
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      {!groups.length && <p className="rounded-xl bg-white/5 p-6 text-sm text-slate-400">Esta sección todavía no tiene productos.</p>}
      {drag.active && createPortal(
        <div ref={floating} aria-hidden="true" data-menu-drag-preview
          style={{ width: drag.active.width, transform: drag.active.transform }}
          className="pointer-events-none fixed left-0 top-0 z-[100] flex min-h-12 items-center gap-3 rounded-xl border border-violet-300/80 bg-[#1d2740] p-2 text-white shadow-xl shadow-black/50">
          {drag.active.source.imageUrl ? (
            // La URL es dinámica y viene del catálogo.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={drag.active.source.imageUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-200">
              {drag.active.source.kind === 'category' ? <Layers className="h-4 w-4" /> : <Package className="h-4 w-4" />}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{drag.active.source.name}</p>
            <p className="truncate text-xs text-violet-200">{drag.active.source.detail}</p>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
