import { EstadoPedido } from '@/components/estado-pedido';
import { useMemo } from 'react';
import { ArrowLeft, Bell, ClipboardList, Coffee, GlassWater, Play, Sparkles } from 'lucide-react';
import { TarjetaProductoPedido } from './tarjeta-producto-pedido';
import type { EstadoPedidos } from './use-pedidos';

interface Props {
  pedidos: EstadoPedidos;
  isAwaitingFirstStart: boolean;
  isExternalSale: boolean;
}

export function BorradorPedido({ pedidos, isAwaitingFirstStart, isExternalSale }: Props) {
  const {
    currentOrder,
    orderLoading,
    addingItemId,
    isSending,
    isStartingStay,
    isCancellingRegistration,
    setMobilePane,
    handleRemoveItem,
    handleOpenEdit,
    handleSendToKitchen,
    handleStartStay,
    handleCancelPendingRegistration,
  } = pedidos;
  const orderStats = useMemo(() => {
    if (!currentOrder) return { total: 0, complimentary: 0, pending: 0 };
    const total = currentOrder.items.reduce((s, i) => s + i.quantity, 0);
    const complimentary = currentOrder.items
      .filter((i) => i.isComplimentary && !i.yapaMemberId)
      .reduce((s, i) => s + i.quantity, 0);
    const pending = currentOrder.items.filter((i) => i.status === 'PENDIENTE').length;
    return { total, complimentary, pending };
  }, [currentOrder]);

  return (
    <>
      <div className="pt-1 border-t border-slate-700/30">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 mb-2">
          Nuevo pedido
        </p>

        {/* Estado del pedido actual */}
        {currentOrder && currentOrder.items.length > 0 && (
          <div className="flex items-center justify-between text-xs mb-2">
            <EstadoPedido status={currentOrder.sentAt ? currentOrder.status : 'PENDIENTE'}
              label={currentOrder.sentAt ? undefined : 'Por confirmar'} className="rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase" />
            <span className="text-[11px] text-slate-400 font-semibold">
              Comanda por: @{currentOrder.user.username}
            </span>
          </div>
        )}

        {/* Lista de ítems */}
        {orderLoading ? (
          <div className="text-center py-6 text-xs text-slate-400">Cargando pedido...</div>
        ) : !currentOrder || currentOrder.items.length === 0 ? (
          <div className="text-center py-6 space-y-2 rounded-xl bg-white/3 border border-white/5 p-4">
            <GlassWater className="mx-auto h-7 w-7 text-slate-500" />
            <p className="text-xs text-slate-300 font-bold">El pedido está vacío</p>
            <p className="text-[11px] text-slate-400">
              Selecciona bebidas en el Menú para agregarlas.
            </p>
            <button
              type="button"
              onClick={() => setMobilePane('menu')}
              className="lg:hidden mt-2 inline-flex items-center gap-1 rounded-xl bg-[#086CA2] px-3 py-1.5 text-xs font-black text-white shadow"
            >
              Ir al Menú de Bebidas →
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Cortesías */}
            {currentOrder.items.some((i) => i.isComplimentary && !i.yapaMemberId) && (
              <div>
                <span className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-menu-cortesia">
                  <Coffee className="h-3 w-3" /> Bebidas de Cortesía
                </span>
                {currentOrder.items
                  .filter((i) => i.isComplimentary && !i.yapaMemberId)
                  .map((item) => (
                    <TarjetaProductoPedido
                      key={item.id}
                      item={item}
                      onEdit={() => handleOpenEdit(item)}
                      onRemove={() => handleRemoveItem(item.id)}
                    />
                  ))}
              </div>
            )}

            {currentOrder.items.some((item) => item.yapaMemberId) && (
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-menu-yapa">
                  <Sparkles aria-hidden="true" className="size-3" /> Yapitas
                </p>
                {currentOrder.items.filter((item) => item.yapaMemberId).map((item) => (
                  <TarjetaProductoPedido key={item.id} item={item}
                    onEdit={() => handleOpenEdit(item)} onRemove={() => handleRemoveItem(item.id)} />
                ))}
              </div>
            )}

            {/* Adicionales */}
            {currentOrder.items.filter((i) => !i.isComplimentary).length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-menu-adicional">
                  <ClipboardList className="h-3 w-3" /> Pedidos Adicionales
                </p>
                {currentOrder.items
                  .filter((i) => !i.isComplimentary)
                  .map((item) => (
                    <TarjetaProductoPedido
                      key={item.id}
                      item={item}
                      onEdit={() => handleOpenEdit(item)}
                      onRemove={() => handleRemoveItem(item.id)}
                    />
                  ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* El pedido provisional se envía a Cocina únicamente al
          iniciar la estadía, en la misma operación atómica. */}
      <div className="pt-2 border-t border-slate-700/50 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Total ítems nuevos: <strong className="text-white">{orderStats.total}</strong></span>
          <span>{isAwaitingFirstStart ? (isExternalSale ? 'Por confirmar' : 'Sin iniciar') : <>Pendientes: <strong className="text-estado-pendiente">{orderStats.pending}</strong></>}</span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {isAwaitingFirstStart ? <>
            <button
              type="button"
              onClick={handleCancelPendingRegistration}
              disabled={isCancellingRegistration || isStartingStay}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" /> {isCancellingRegistration ? 'Cancelando...' : 'Cancelar registro'}
            </button>
            <button
              type="button"
              onClick={handleStartStay}
              disabled={isStartingStay || isCancellingRegistration}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black text-white shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${isExternalSale
                ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-[#34d399]'
                : 'bg-gradient-to-r from-[#086CA2] via-[#C659A2] to-[#F86A7B]'
              }`}
            >
              <Play className="h-4 w-4" /> {isStartingStay
                ? 'Confirmando...'
                : isExternalSale
                  ? orderStats.total > 0 ? `Confirmar y enviar pedido (${orderStats.total})` : 'Confirmar pedido'
                  : orderStats.total > 0 ? `Iniciar y enviar pedido (${orderStats.total})` : 'Iniciar estadía'
              }
            </button>
          </> : <>
            <button
              type="button"
              onClick={() => setMobilePane('menu')}
              className="lg:hidden flex-1 py-2.5 rounded-xl bg-white/10 text-white text-xs font-bold hover:bg-white/15 transition text-center"
            >
              + Agregar más bebidas
            </button>

            <button
              onClick={handleSendToKitchen}
              disabled={
                !currentOrder ||
                currentOrder.items.length === 0 ||
                orderStats.pending === 0 ||
                addingItemId !== null ||
                isSending
              }
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#086CA2] via-[#C659A2] to-[#F86A7B] py-2.5 text-xs font-black text-white shadow-lg transition active:scale-95 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Bell className="h-4 w-4" />
              Enviar pedido{orderStats.pending > 0 ? ` (${orderStats.pending} nuevas)` : ''}
            </button>
          </>}
        </div>
      </div>
    </>
  );
}
