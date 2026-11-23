import { Pencil, Trash2 } from 'lucide-react';
import type { OrderItemData } from './tipos-pedido';
import { seccionDelItem } from './tipos-pedido';
import { SECCION_MENU } from '@/components/etiqueta-seccion-menu';

export function TarjetaProductoPedido({
  item,
  onEdit,
  onRemove,
}: {
  item: OrderItemData;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const canEdit = item.status === 'PENDIENTE';
  const section = seccionDelItem(item);

  return (
    <div className="flex justify-center items-center gap-1.5 p-3 rounded-2xl bg-white/4 border border-white/8 mb-2">
      <div className="flex-1 min-w-0">
        <div className="flex min-w-0 items-center justify-start gap-2">
          <p className="min-w-0 break-words text-sm font-black text-white leading-snug">
            {item.menuItem.name}
          </p>

        </div>

        {(item.isComplimentary || item.destination === 'ENTREGA_DIRECTA') && (
          <p className="mt-0.5 text-[11px] text-slate-400">
            {section === 'YAPA' && <span className="text-menu-yapa">Yapa</span>}
            {section === 'CORTESIA' && <span className="text-menu-cortesia">Cortesía</span>}
            {item.destination === 'ENTREGA_DIRECTA' && (
              <>{item.isComplimentary && ' · '}Entrega directa</>
            )}
          </p>
        )}
        {item.notes && (
          <p className="text-[11px] text-slate-500 italic mt-0.5">{item.notes}</p>
        )}
        {item.upsizeQuantity > 0 && (
          <p className="text-[10px] font-bold text-[#fcd34d] mt-0.5">{item.upsizeQuantity} agrandado{item.upsizeQuantity !== 1 ? 's' : ''}</p>
        )}
      </div>

      {canEdit && (
        <div className="flex items-center gap-1 shrink-0">
          <span className={`shrink-0 rounded-xl px-2.5 py-1 text-center leading-none ${SECCION_MENU[section].tone}`}>
            <strong className="text-sm font-black">{item.quantity}</strong>
            <span className="ml-1 text-[9px] font-bold uppercase">{item.quantity === 1 ? 'unidad' : 'unidades'}</span>
          </span>
          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg bg-white/8 p-1.5 text-slate-400 transition hover:bg-white/15 hover:text-white"
            title="Editar"
            aria-label="Editar"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="rounded-lg bg-rose-500/10 p-1.5 text-rose-400 transition hover:bg-rose-500/25"
            title="Eliminar"
            aria-label="Eliminar"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
