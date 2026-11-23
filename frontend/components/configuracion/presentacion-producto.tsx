import type { ReactNode } from 'react';
import { Archive, Edit3, Power, RotateCcw, Trash2 } from 'lucide-react';
import type { CatalogProduct } from './editor-producto';

export const catalogIconButton = 'inline-flex size-8 shrink-0 items-center justify-center rounded-lg border';

export function PrecioProducto({ product }: { product: CatalogProduct }) {
  const price = product.isAdditional && product.price !== null ? `Bs ${product.price.toFixed(2)}`
    : product.isComplimentary ? 'Incluido (Bs 0)' : '—';
  return (
    <span className={`text-[11px] font-semibold leading-4 tabular-nums ${product.isAdditional ? 'text-emerald-300' : 'text-slate-400'}`}>
      {price}
    </span>
  );
}

export function MiniaturaProducto({ product }: { product: CatalogProduct }) {
  const base = 'size-10 shrink-0 rounded-xl border border-white/10 bg-white/5';
  return product.imageUrl ? (
    // La URL de la imagen viene del catálogo.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={product.imageUrl} loading="lazy" alt="" className={`${base} object-cover`} />
  ) : (
    <span aria-hidden="true" className={`${base} flex items-center justify-center text-sm font-bold text-slate-400`}>
      {product.name.charAt(0).toUpperCase()}
    </span>
  );
}

const availabilityTone = {
  active: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/35 ring-inset hover:bg-emerald-500/30',
  inactive: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/30 ring-inset hover:bg-rose-500/25',
};

export function accionArchivoProducto(product: CatalogProduct, onArchive: () => Promise<void>, onRemove: () => Promise<void>) {
  if (product.isArchived) {
    return { Icon: RotateCcw, label: 'Desarchivar producto', color: 'bg-purple-500/10 text-purple-300 hover:bg-purple-500/25', run: onArchive };
  }
  if (product.canDelete) {
    return { Icon: Trash2, label: 'Eliminar producto', color: 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/25', run: onRemove };
  }
  return { Icon: Archive, label: 'Archivar producto', color: 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/25', run: onArchive };
}

function AccionProducto({ label, title = label, onClick, children, color, disabled, expanded, controls, pressed }: {
  label: string;
  title?: string;
  onClick: () => void;
  children: ReactNode;
  color: string;
  disabled?: boolean;
  expanded?: boolean;
  controls?: string;
  pressed?: boolean;
}) {
  return (
    <button type="button" aria-label={label} title={title} aria-expanded={expanded} aria-pressed={pressed}
      aria-controls={controls} disabled={disabled} onClick={onClick}
      className={`${catalogIconButton} border-transparent transition disabled:opacity-40 ${color}`}>
      {children}
    </button>
  );
}

export function AccionesProducto({ product, editing, formId, busy, onEdit, onToggle, onAction, action }: {
  product: CatalogProduct;
  editing: boolean;
  formId: string;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onAction: () => void;
  action: ReturnType<typeof accionArchivoProducto>;
}) {
  const { isAvailable } = product;
  return (
    <div className="flex shrink-0 justify-center gap-1">
      {!product.isArchived && (
        <>
          <AccionProducto label="Editar producto" onClick={onEdit} disabled={busy || editing}
            expanded={editing} controls={editing ? formId : undefined} color="bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white">
            <Edit3 aria-hidden="true" className="size-4" />
          </AccionProducto>
          <AccionProducto label="Disponible en el menú" title={isAvailable ? 'Desactivar en el menú' : 'Activar en el menú'}
            pressed={isAvailable} onClick={onToggle} disabled={busy || editing}
            color={isAvailable ? availabilityTone.active : availabilityTone.inactive}>
            <Power aria-hidden="true" className="size-4" />
          </AccionProducto>
        </>
      )}
      <AccionProducto label={action.label} onClick={onAction} disabled={busy || editing} color={action.color}>
        <action.Icon aria-hidden="true" className="size-4" />
      </AccionProducto>
    </div>
  );
}
