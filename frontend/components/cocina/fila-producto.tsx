import { EstadoPedido } from '@/components/estado-pedido';
import { CheckSquare, NotebookPen, Square } from 'lucide-react';
import type { ProductoCocina, Unidades } from './tipos-cocina';
import { ControlCantidad } from './control-cantidad';
import { porPreparar } from './preparacion';

interface ItemRowProps {
  item: ProductoCocina;
  selection: Unidades;
  isConfirming: boolean;
  onSelectionChange: (field: 'regular' | 'upsize', value: number) => void;
  onToggleSelection: () => void;
}

export function FilaProducto({ item, selection, isConfirming, onSelectionChange, onToggleSelection }: ItemRowProps) {
  const selectedBg = item.yapaMemberId ? 'bg-menu-yapa/10 border-menu-yapa/25' : item.isComplimentary
    ? 'bg-menu-cortesia/10 border-menu-cortesia/25'
    : 'bg-menu-adicional/10 border-menu-adicional/25';
  const requestedRegular = item.quantity - item.upsizeQuantity;
  const { regular: remainingRegular, upsize: remainingUpsize } = porPreparar(item);
  const fullyPrepared = remainingRegular === 0 && remainingUpsize === 0;
  const fullyDelivered =
    item.deliveredRegularQuantity === requestedRegular &&
    item.deliveredUpsizeQuantity === item.upsizeQuantity;
  const status = fullyDelivered ? 'ENTREGADO' : fullyPrepared ? 'LISTO' : item.status;
  const quantityTone = item.yapaMemberId ? 'bg-menu-yapa/15 text-menu-yapa'
    : item.isComplimentary ? 'bg-menu-cortesia/15 text-menu-cortesia' : 'bg-menu-adicional/15 text-menu-adicional';
  const selectedUnits = selection.regular + selection.upsize;
  const isRepeatedProduct = item.quantity > 1;

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 mb-1.5 transition ${fullyDelivered
        ? 'border-estado-entregado/25 bg-transparent'
        : selectedUnits > 0 ? `border ${selectedBg}` : 'border-transparent bg-white/3'
        }`}
    >
      <div className="min-w-0">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <span className={`min-w-0 break-words text-base font-black ${fullyDelivered ? 'line-through text-slate-400' : 'text-white'}`}>
            {item.menuItem.name}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <span className={`rounded-xl px-2.5 py-1 text-center leading-none ${quantityTone}`}>
              <strong className="text-base font-black">{item.quantity}</strong>
              <span className="ml-1 text-[9px] font-bold uppercase">{item.quantity === 1 ? 'unidad' : 'unidades'}</span></span>
            <EstadoPedido status={status} iconOnly className="h-8 w-8 justify-center rounded-lg" />
          </div>
        </div>
        {item.yapaMemberId && <p className="text-[11px] font-bold text-menu-yapa">Yapa</p>}
        {item.upsizeQuantity > 0 && <p className="text-[11px] font-bold text-[#fcd34d] mt-0.5">{item.upsizeQuantity} agrandado{item.upsizeQuantity !== 1 ? 's' : ''}</p>}
        {item.notes && (
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-yellow-400/80"><NotebookPen aria-hidden="true" className="h-3 w-3 shrink-0" /> {item.notes}</p>
        )}
      </div>

      {!fullyDelivered && (
        <div className="mt-2 grid gap-1.5">
          {isRepeatedProduct && remainingRegular > 0 && (
            <ControlCantidad
              label="Normales a enviar"
              value={selection.regular}
              remaining={remainingRegular}
              isConfirming={isConfirming}
              onChange={(next) => onSelectionChange('regular', next)}
            />
          )}
          {isRepeatedProduct && remainingUpsize > 0 && (
            <ControlCantidad
              label="Agrandados a enviar"
              value={selection.upsize}
              remaining={remainingUpsize}
              isConfirming={isConfirming}
              onChange={(next) => onSelectionChange('upsize', next)}
            />
          )}
          {!isRepeatedProduct && !fullyPrepared && (
            <button
              type="button"
              onClick={onToggleSelection}
              disabled={isConfirming}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-black transition ${selectedUnits > 0
                ? 'border-[#C659A2]/50 bg-[#C659A2]/15 text-pink-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
            >
              {selectedUnits > 0 ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
              {selectedUnits > 0 ? 'Seleccionado' : 'Seleccionar listo'}
            </button>
          )}
          {isRepeatedProduct && selectedUnits > 0 && (
            <p className="text-right text-[10px] font-bold text-[#f0abfc]">{selectedUnits} unidad{selectedUnits !== 1 ? 'es' : ''} seleccionada{selectedUnits !== 1 ? 's' : ''}</p>
          )}
        </div>
      )}
    </div>
  );
}
