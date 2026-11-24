import { Pencil, Trash2 } from 'lucide-react';
import type { DatosProductoPedido } from './tipos-pedido';
import { seccionDelItem } from './tipos-pedido';
import { ESTILOS_SECCION_MENU } from '@/components/etiqueta-seccion-menu';

export function TarjetaProductoPedido({
  elemento,
  alEditar,
  alEliminar,
}: {
  elemento: DatosProductoPedido;
  alEditar: () => void;
  alEliminar: () => void;
}) {
  const puedeEditar = elemento.status === 'PENDIENTE';
  const seccion = seccionDelItem(elemento);

  return (
    <div className="flex justify-center items-center gap-1.5 p-3 rounded-2xl bg-white/4 border border-white/8 mb-2">
      <div className="flex-1 min-w-0">
        <div className="flex min-w-0 items-center justify-start gap-2">
          <p className="min-w-0 break-words text-sm font-black text-white leading-snug">
            {elemento.menuItem.name}
          </p>

        </div>

        {(elemento.isComplimentary || elemento.destination === 'ENTREGA_DIRECTA') && (
          <p className="mt-0.5 text-[11px] text-slate-400">
            {seccion === 'YAPA' && <span className="text-menu-yapa">Yapa</span>}
            {seccion === 'CORTESIA' && <span className="text-menu-cortesia">Cortesía</span>}
            {elemento.destination === 'ENTREGA_DIRECTA' && (
              <>{elemento.isComplimentary && ' · '}Entrega directa</>
            )}
          </p>
        )}
        {elemento.notes && (
          <p className="text-[11px] text-slate-500 italic mt-0.5">{elemento.notes}</p>
        )}
        {elemento.upsizeQuantity > 0 && (
          <p className="text-[10px] font-bold text-[#fcd34d] mt-0.5">{elemento.upsizeQuantity} agrandado{elemento.upsizeQuantity !== 1 ? 's' : ''}</p>
        )}
      </div>

      {puedeEditar && (
        <div className="flex items-center gap-1 shrink-0">
          <span className={`shrink-0 rounded-xl px-2.5 py-1 text-center leading-none ${ESTILOS_SECCION_MENU[seccion].tono}`}>
            <strong className="text-sm font-black">{elemento.quantity}</strong>
            <span className="ml-1 text-[9px] font-bold uppercase">{elemento.quantity === 1 ? 'unidad' : 'unidades'}</span>
          </span>
          <button
            type="button"
            onClick={alEditar}
            className="rounded-lg bg-white/8 p-1.5 text-slate-400 transition hover:bg-white/15 hover:text-white"
            title="Editar"
            aria-label="Editar"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={alEliminar}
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
