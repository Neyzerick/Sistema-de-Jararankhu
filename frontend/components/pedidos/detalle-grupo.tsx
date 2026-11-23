import { EstadoPedido, ESTADO_PEDIDO } from '@/components/estado-pedido';
import { Bell, CheckCircle2, ChevronUp, ClipboardList, Clock3, Coffee, Receipt, ShoppingBag, Sparkles, Users } from 'lucide-react';
import type { ActiveGroupData } from './tipos-pedido';
import { getItemFulfillment } from './avance-pedido';
import { getExternalSaleReference, getGroupLabel, isExternalSale } from '@/lib/hora-estadia';
import { FilaProductoEnviado } from './fila-producto-enviado';
import { BorradorPedido } from './borrador-pedido';
import type { EstadoPedidos } from './use-pedidos';
import { estadoYapa } from './estado-yapa';
import { AvisosYapa } from './avisos-yapa';

export function DetalleGrupo({ pedidos, group }: { pedidos: EstadoPedidos; group: ActiveGroupData }) {
  const {
    handleToggleGroup,
    handleDeliverAllPreparedUnits,
    totalComplimentaryRequested,
    maxComplimentary,
    complimentaryLeft,
  } = pedidos;
  const isAwaitingFirstStart = group.status === 'PENDIENTE';
  const externalSale = isExternalSale(group);
  const reference = externalSale ? getExternalSaleReference(group.clientName) : '';
  // Todos los batches enviados (ya con sentAt) del grupo actual
  const sentBatches = (group.orders || [])
    .filter((o) => o.sentAt)
    .sort((a, b) => a.batchNumber - b.batchNumber);

  // Batches con ítems LISTO (para el botón de entregar)
  const readyBatches = sentBatches.filter((order) =>
    order.items.some((item) => getItemFulfillment(item).readyToDeliver > 0),
  );
  const hasReadyItems = readyBatches.length > 0;

  // Batches entregados (colapsables)
  const deliveredBatches = sentBatches.filter((o) => o.status === 'ENTREGADO');
  const activeBatches = sentBatches.filter((o) => o.status !== 'ENTREGADO');
  const deliveredProducts = Array.from(
    deliveredBatches.flatMap((batch) => batch.items)
      .filter((item) => item.status === 'ENTREGADO')
      .reduce((acc, item) => {
        const key = `${item.menuItemId}:${Boolean(item.yapaMemberId)}`;
        const name = item.yapaMemberId ? `${item.menuItem.name} · Yapa` : item.menuItem.name;
        const current = acc.get(key) || { name, quantity: 0 };
        current.quantity += item.quantity;
        acc.set(key, current);
        return acc;
      }, new Map<string, { name: string; quantity: number }>()),
  );

  return (
    <div

      className="w-full rounded-2xl border-2 border-[#086CA2]/80 bg-gradient-to-b from-[#111e38] to-[#0c162c] shadow-2xl overflow-hidden transition"
    >
      {/* Cabecera del grupo desplegado */}
      <div className="p-3.5 border-b border-slate-700/50 flex items-center justify-between gap-2 bg-white/5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {externalSale
              ? <ShoppingBag className="h-5 w-5 text-emerald-400 shrink-0" />
              : isAwaitingFirstStart
                ? <Receipt className="h-5 w-5 text-amber-300 shrink-0" />
                : <Clock3 className="h-5 w-5 text-[#38bdf8] shrink-0" />
            }
            <h3 className="text-2xl font-black text-white tracking-tight">
              {getGroupLabel(group)}
            </h3>
            {externalSale ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                <ShoppingBag aria-hidden="true" className="h-3 w-3" /> Venta externa
              </span>
            ) : (
              <span className="text-xs text-slate-300 font-semibold inline-flex items-center gap-1 bg-white/10 px-2.5 py-0.5 rounded-full">
                <Users className="h-3 w-3" /> {group.peopleCount} pers.
              </span>
            )}
          </div>
          {reference && <p className="mt-1 text-xs text-slate-300">Referencia · {reference}</p>}
        </div>

        <button
          type="button"
          onClick={() => handleToggleGroup(group)}
          className="flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:text-white transition shrink-0"
          title="Contraer pedido"
        >
          <span>Contraer</span>
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* ── Alerta PEDIDO LISTO ── */}
      {hasReadyItems && (
        <div className="mx-3.5 mt-3.5 flex items-center justify-between rounded-2xl border border-estado-listo/50 bg-estado-listo/15 p-3 text-xs font-bold text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.2)] animate-pulse">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-estado-listo animate-bounce shrink-0" />
            <div>
              <p className="text-sm font-black text-white">¡PEDIDO LISTO EN COCINA!</p>
              <p className="text-[11px] text-estado-listo">
                {readyBatches.length} pedido(s) preparado(s). Recoge y entrega a la mesa.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Contenido */}
      <div className="p-3.5 space-y-3">
        {/* Badge de cortesías */}
        {!externalSale && (complimentaryLeft > 0 ? (
          <div className="flex items-center gap-2 bg-amber-500/15 border border-amber-500/30 rounded-xl px-3 py-2">
            <Coffee className="h-4 w-4 text-amber-400 shrink-0" />
            <div>
              <p className="text-xs font-black text-amber-300">
                {complimentaryLeft} bebida{complimentaryLeft !== 1 ? 's' : ''} de cortesía pendiente{complimentaryLeft !== 1 ? 's' : ''} por pedir
              </p>
              <p className="text-[10px] text-amber-500 font-semibold">
                {totalComplimentaryRequested} de {maxComplimentary} pedidas
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <p className="text-xs font-black text-emerald-300">
              Todas las cortesías pedidas ({maxComplimentary}/{maxComplimentary})
            </p>
          </div>
        ))}
        {!externalSale && <AvisosYapa {...estadoYapa(group, pedidos.yapaNow)} />}

        {/* ── PEDIDOS ACTIVOS (EN_PREPARACION / LISTO) ── */}
        {activeBatches.map((batch) => {
          const batchTotals = batch.items.reduce(
            (totals, item) => {
              const fulfillment = getItemFulfillment(item);
              return {
                total: totals.total + fulfillment.total,
                prepared: totals.prepared + fulfillment.prepared,
                delivered: totals.delivered + fulfillment.delivered,
                readyToDeliver: totals.readyToDeliver + fulfillment.readyToDeliver,
              };
            },
            { total: 0, prepared: 0, delivered: 0, readyToDeliver: 0 },
          );
          const unitsStillCooking = batchTotals.total - batchTotals.prepared;
          const isFullyReady = batchTotals.prepared === batchTotals.total && batchTotals.delivered < batchTotals.total;
          const isPartiallyReady = batchTotals.readyToDeliver > 0 && unitsStillCooking > 0;
          const status = batch.status === 'CANCELADO' ? 'CANCELADO' : isFullyReady ? 'LISTO' : batch.status;
          const label = status === 'LISTO' ? '¡Todo preparado!'
            : status === 'EN_PREPARACION' ? `${unitsStillCooking} en preparación` : undefined;
          return (
            <div
              key={batch.id}
              className={`rounded-xl border p-3 space-y-2 ${status === 'CANCELADO'
                ? 'border-estado-cancelado/25 bg-estado-cancelado/5'
                : isFullyReady || isPartiallyReady
                  ? 'border-estado-listo/30 bg-estado-listo/5'
                  : 'border-white/10 bg-white/3'
                }`}
            >
              {/* Header del pedido */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-black text-slate-200">
                    Pedido #{batch.batchNumber}
                  </span>
                  <EstadoPedido status={status} label={label} className="rounded-full px-2 py-0.5 text-[10px] font-bold" />
                </div>
                {/* Botón entregar preparados de este pedido */}
                {batchTotals.readyToDeliver > 0 && (
                  <button
                    type="button"
                    onClick={() => handleDeliverAllPreparedUnits(batch)}
                    className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3 py-1.5 text-[11px] font-black text-white shadow transition hover:brightness-110 active:scale-95"
                    title="Entregar únicamente los ítems preparados a la mesa"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isFullyReady ? 'Entregar' : `Entregar (${batchTotals.readyToDeliver})`}</span>
                  </button>
                )}
              </div>

              {/* Ítems del pedido (compactos) */}
              <div className="space-y-1">
                {batch.items.some((i) => i.isComplimentary && !i.yapaMemberId) && (
                  <div>
                    <p className="text-[9px] font-extrabold uppercase tracking-widest text-menu-cortesia mb-1 flex items-center gap-1">
                      <Coffee className="h-2.5 w-2.5" /> Cortesías
                    </p>
                    {batch.items.filter((i) => i.isComplimentary && !i.yapaMemberId).map((item) => (
                      <FilaProductoEnviado
                        key={item.id}
                        item={item}
                      />
                    ))}
                  </div>
                )}
                {batch.items.some((item) => item.yapaMemberId) && (
                  <div>
                    <p className="mb-1 flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-widest text-menu-yapa">
                      <Sparkles aria-hidden="true" className="size-3" /> Yapitas
                    </p>
                    {batch.items.filter((item) => item.yapaMemberId).map((item) => <FilaProductoEnviado key={item.id} item={item} />)}
                  </div>
                )}
                {batch.items.filter((i) => !i.isComplimentary).length > 0 && (
                  <div>
                    <p className="text-[9px] font-extrabold uppercase tracking-widest text-menu-adicional mb-1 flex items-center gap-1 mt-1.5">
                      <ClipboardList className="h-2.5 w-2.5" /> Adicionales
                    </p>
                    {batch.items.filter((i) => !i.isComplimentary).map((item) => (
                      <FilaProductoEnviado
                        key={item.id}
                        item={item}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* ── PEDIDOS ENTREGADOS (colapsados) ── */}
        {deliveredBatches.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer list-none flex items-center gap-2 text-[11px] font-bold text-estado-entregado hover:text-green-200 transition py-1">
              <ESTADO_PEDIDO.ENTREGADO.Icon aria-hidden="true" className="h-3.5 w-3.5" />
              {deliveredBatches.length} pedido{deliveredBatches.length !== 1 ? 's' : ''} entregado{deliveredBatches.length !== 1 ? 's' : ''}
              <span className="ml-auto text-[9px] text-slate-600 group-open:hidden">▼ ver</span>
              <span className="ml-auto text-[9px] text-slate-600 hidden group-open:inline">▲ ocultar</span>
            </summary>
            <div className="mt-1 space-y-1.5 pl-2">
              {deliveredProducts.length > 0 && (
                <div className="rounded-lg border border-estado-entregado/25 px-3 py-2 text-[10px]">
                  <p className="mb-1 font-black uppercase tracking-wide text-estado-entregado">Productos entregados</p>
                  {deliveredProducts.map(([key, item]) => (
                    <div key={key} className="flex justify-between text-slate-300"><span>{item.name}</span><span className="font-black text-estado-entregado">×{item.quantity}</span></div>
                  ))}
                </div>
              )}

            </div>
          </details>
        )}

        <BorradorPedido pedidos={pedidos} isExternalSale={externalSale} isAwaitingFirstStart={isAwaitingFirstStart} />
      </div>
    </div>
  );
}
