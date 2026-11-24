import { EstadoPedido, estiloEstadoPedido } from '@/components/estado-pedido';
import type { DatosProductoPedido } from './tipos-pedido';
import { obtenerAvanceProducto } from './avance-pedido';

export function FilaProductoEnviado({ elemento }: { elemento: DatosProductoPedido }) {
  const avance = obtenerAvanceProducto(elemento);
  const esListo = avance.readyToDeliver > 0;
  const esEntregado = avance.isFullyDelivered;
  const estado = elemento.status === 'CANCELADO' ? 'CANCELADO'
    : esEntregado ? 'ENTREGADO'
      : esListo ? 'LISTO'
        : elemento.status;
  const etiquetaEstado = estado === 'LISTO' ? `${avance.readyToDeliver} listo(s)`
    : estado === 'EN_PREPARACION' && avance.delivered > 0 ? 'Entrega parcial' : undefined;
  const tono = estiloEstadoPedido(estado)?.tono ?? 'border-white/10 text-slate-300';

  return (
    <div className={`flex justify-center items-center gap-1.5 p-3 rounded-lg border text-xs transition ${tono}`}>
      <div className="flex-1 min-w-0">
        <div className="min-w-0 items-center justify-start gap-2">
          <span className="min-w-0 break-words text-sm font-black">
            {elemento.menuItem.name}
          </span>
        </div>

        {elemento.destination === 'ENTREGA_DIRECTA' && <span className="text-[10px] font-semibold text-emerald-200">Entrega directa</span>}
        {elemento.yapaMemberId && <p className="text-[10px] font-semibold text-menu-yapa">Yapa</p>}
        {elemento.upsizeQuantity > 0 && <span className="text-[10px] font-bold text-[#fcd34d] w-full">{elemento.upsizeQuantity} agrandado{elemento.upsizeQuantity !== 1 ? 's' : ''}</span>}
        {elemento.notes && <span className="text-[10px] italic text-yellow-300 w-full truncate">Nota: {elemento.notes}</span>}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-xl bg-white/5 px-2.5 py-1 text-center leading-none">
            <strong className="text-sm font-black">{elemento.quantity}</strong>
            <span className="ml-1 text-[9px] font-bold uppercase">{elemento.quantity === 1 ? 'unidad' : 'unidades'}</span>
          </span>
          <EstadoPedido estado={estado} etiqueta={etiquetaEstado} soloIcono claseCss="h-8 w-8 justify-center rounded-lg" />
        </div>
      </div>

    </div>
  );
}
