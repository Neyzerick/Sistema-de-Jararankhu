import { EstadoPedido, estiloEstadoPedido } from '@/components/estado-pedido';
import type { OrderItemData } from './tipos-pedido';
import { getItemFulfillment } from './avance-pedido';

export function FilaProductoEnviado({ item }: { item: OrderItemData }) {
  const fulfillment = getItemFulfillment(item);
  const isReady = fulfillment.readyToDeliver > 0;
  const isDelivered = fulfillment.isFullyDelivered;
  const status = item.status === 'CANCELADO' ? 'CANCELADO'
    : isDelivered ? 'ENTREGADO'
      : isReady ? 'LISTO'
        : item.status;
  const statusLabel = status === 'LISTO' ? `${fulfillment.readyToDeliver} listo(s)`
    : status === 'EN_PREPARACION' && fulfillment.delivered > 0 ? 'Entrega parcial' : undefined;
  const tone = estiloEstadoPedido(status)?.tone ?? 'border-white/10 text-slate-300';

  return (
    <div className={`flex justify-center items-center gap-1.5 p-3 rounded-lg border text-xs transition ${tone}`}>
      <div className="flex-1 min-w-0">
        <div className="min-w-0 items-center justify-start gap-2">
          <span className="min-w-0 break-words text-sm font-black">
            {item.menuItem.name}
          </span>
        </div>

        {item.destination === 'ENTREGA_DIRECTA' && <span className="text-[10px] font-semibold text-emerald-200">Entrega directa</span>}
        {item.yapaMemberId && <p className="text-[10px] font-semibold text-menu-yapa">Yapa</p>}
        {item.upsizeQuantity > 0 && <span className="text-[10px] font-bold text-[#fcd34d] w-full">{item.upsizeQuantity} agrandado{item.upsizeQuantity !== 1 ? 's' : ''}</span>}
        {item.notes && <span className="text-[10px] italic text-yellow-300 w-full truncate">Nota: {item.notes}</span>}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-xl bg-white/5 px-2.5 py-1 text-center leading-none">
            <strong className="text-sm font-black">{item.quantity}</strong>
            <span className="ml-1 text-[9px] font-bold uppercase">{item.quantity === 1 ? 'unidad' : 'unidades'}</span>
          </span>
          <EstadoPedido status={status} label={statusLabel} iconOnly className="h-8 w-8 justify-center rounded-lg" />
        </div>
      </div>

    </div>
  );
}
