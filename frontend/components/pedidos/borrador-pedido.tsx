import { EstadoPedido } from '@/components/estado-pedido';
import { useSesion } from '@/components/proveedor-sesion';
import { permiteAccesoRuta } from '@/lib/permisos-sesion';
import Link from 'next/link';
import { useMemo } from 'react';
import { ArrowLeft, Banknote, Bell, ClipboardList, Coffee, GlassWater, Play, Sparkles } from 'lucide-react';
import { TarjetaProductoPedido } from './tarjeta-producto-pedido';
import { agruparYapitas } from './agrupar-yapitas';
import type { EstadoPedidos } from './use-pedidos';

interface PropiedadesBorradorPedido {
  pedidos: EstadoPedidos;
  pendienteDeInicio: boolean;
  esVentaExterna: boolean;
}

export function BorradorPedido({ pedidos, pendienteDeInicio, esVentaExterna }: PropiedadesBorradorPedido) {
  const { usuario } = useSesion();
  const {
    pedidoActual,
    cargandoPedido: cargaPedidoEnCurso,
    idProductoAgregando: idProductoQueSeAgrega,
    enviandoPedido: envioEnCurso,
    iniciandoEstadia: inicioEnCurso,
    cancelandoRegistro: registroEnCancelacion,
    establecerPanelMovil: establecerMovilPanel,
    quitarProducto,
    abrirEdicion: abrirEditorProducto,
    enviarACocina,
    iniciarEstadia,
    cancelarRegistroPendiente: cancelarRegistroSeleccionado,
  } = pedidos;
  const resumenPedido = useMemo(() => {
    if (!pedidoActual) return { total: 0, complimentary: 0, pending: 0 };
    const total = pedidoActual.items.reduce((s, i) => s + i.quantity, 0);
    const cortesia = pedidoActual.items
      .filter((i) => i.isComplimentary && !i.yapaMemberId)
      .reduce((s, i) => s + i.quantity, 0);
    const pendiente = pedidoActual.items.filter((i) => i.status === 'PENDIENTE').length;
    return { total, complimentary: cortesia, pending: pendiente };
  }, [pedidoActual]);
  const yapitas = agruparYapitas(pedidoActual?.items ?? []);
  const grupo = pedidos.grupoSeleccionado;
  const mostrarCobro = esVentaExterna && grupo?.orders.some(pedido => pedido.sentAt && pedido.status !== 'CANCELADO') &&
    resumenPedido.total === 0 && !cargaPedidoEnCurso && idProductoQueSeAgrega === null && !envioEnCurso &&
    permiteAccesoRuta('/dashboard/cash', usuario);

  return (
    <>
      <div className="pt-1 border-t border-slate-700/30">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 mb-2">
          Nuevo pedido
        </p>

        {/* Estado del pedido actual */}
        {pedidoActual && pedidoActual.items.length > 0 && (
          <div className="flex items-center justify-between text-xs mb-2">
            <EstadoPedido estado={pedidoActual.sentAt ? pedidoActual.status : 'PENDIENTE'}
              etiqueta={pedidoActual.sentAt ? undefined : 'Por confirmar'} claseCss="rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase" />
            <span className="text-[11px] text-slate-400 font-semibold">
              Comanda por: @{pedidoActual.user.username}
            </span>
          </div>
        )}

        {/* Lista de ítems */}
        {cargaPedidoEnCurso ? (
          <div className="text-center py-6 text-xs text-slate-400">Cargando pedido...</div>
        ) : !pedidoActual || pedidoActual.items.length === 0 ? (
          <div className="text-center py-6 space-y-2 rounded-xl bg-white/3 border border-white/5 p-4">
            <GlassWater className="mx-auto h-7 w-7 text-slate-500" />
            <p className="text-xs text-slate-300 font-bold">El pedido está vacío</p>
            <p className="text-[11px] text-slate-400">
              Selecciona bebidas en el Menú para agregarlas.
            </p>
            <button
              type="button"
              onClick={() => establecerMovilPanel('menu')}
              className="lg:hidden mt-2 inline-flex items-center gap-1 rounded-xl bg-[#086CA2] px-3 py-1.5 text-xs font-black text-white shadow"
            >
              Ir al Menú de Bebidas →
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Cortesías */}
            {pedidoActual.items.some((i) => i.isComplimentary && !i.yapaMemberId) && (
              <div>
                <span className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-menu-cortesia">
                  <Coffee className="h-3 w-3" /> Bebidas de Cortesía
                </span>
                {pedidoActual.items
                  .filter((i) => i.isComplimentary && !i.yapaMemberId)
                  .map((elemento) => (
                    <TarjetaProductoPedido
                      key={elemento.id}
                      elemento={elemento}
                      alEditar={() => abrirEditorProducto(elemento)}
                      alEliminar={() => quitarProducto(elemento.id)}
                    />
                  ))}
              </div>
            )}

            {yapitas.size > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-menu-yapa">
                  <Sparkles aria-hidden="true" className="size-3" /> Yapitas
                </p>
                {Array.from(yapitas, ([clave, { unidad, cantidad }]) => (
                  <TarjetaProductoPedido key={clave} elemento={unidad} cantidad={cantidad}
                    alEditar={() => abrirEditorProducto(unidad)} alEliminar={() => quitarProducto(unidad.id)} />
                ))}
              </div>
            )}

            {/* Adicionales */}
            {pedidoActual.items.filter((i) => !i.isComplimentary).length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-menu-adicional">
                  <ClipboardList className="h-3 w-3" /> Pedidos Adicionales
                </p>
                {pedidoActual.items
                  .filter((i) => !i.isComplimentary)
                  .map((elemento) => (
                    <TarjetaProductoPedido
                      key={elemento.id}
                      elemento={elemento}
                      alEditar={() => abrirEditorProducto(elemento)}
                      alEliminar={() => quitarProducto(elemento.id)}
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
          <span>Total ítems nuevos: <strong className="text-white">{resumenPedido.total}</strong></span>
          <span>{pendienteDeInicio ? (esVentaExterna ? 'Por confirmar' : 'Sin iniciar') : <>Pendientes: <strong className="text-estado-pendiente">{resumenPedido.pending}</strong></>}</span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {pendienteDeInicio ? <>
            <button
              type="button"
              onClick={cancelarRegistroSeleccionado}
              disabled={registroEnCancelacion || inicioEnCurso}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" /> {registroEnCancelacion ? 'Cancelando...' : 'Cancelar registro'}
            </button>
            <button
              type="button"
              onClick={iniciarEstadia}
              disabled={inicioEnCurso || registroEnCancelacion || (esVentaExterna && (!resumenPedido.total || idProductoQueSeAgrega !== null))}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black text-white shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${esVentaExterna
                ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-[#34d399]'
                : 'bg-gradient-to-r from-[#086CA2] via-[#C659A2] to-[#F86A7B]'
              }`}
            >
              <Play className="h-4 w-4" /> {inicioEnCurso
                ? 'Confirmando...'
                : esVentaExterna
                  ? `Enviar pedido (${resumenPedido.total})`
                  : resumenPedido.total > 0 ? `Iniciar y enviar pedido (${resumenPedido.total})` : 'Iniciar estadía'
              }
            </button>
          </> : <>
            <button
              type="button"
              onClick={() => establecerMovilPanel('menu')}
              className="lg:hidden flex-1 py-2.5 rounded-xl bg-white/10 text-white text-xs font-bold hover:bg-white/15 transition text-center"
            >
              + Agregar más bebidas
            </button>

            {mostrarCobro && grupo ? (
              <Link href={`/dashboard/cash?cobrar=${encodeURIComponent(grupo.id)}`}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white hover:bg-emerald-500">
                <Banknote className="h-4 w-4" /> Cobrar pedido
              </Link>
            ) : <button
              onClick={enviarACocina}
              disabled={
                !pedidoActual ||
                pedidoActual.items.length === 0 ||
                resumenPedido.pending === 0 ||
                idProductoQueSeAgrega !== null ||
                envioEnCurso
              }
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#086CA2] via-[#C659A2] to-[#F86A7B] py-2.5 text-xs font-black text-white shadow-lg transition active:scale-95 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Bell className="h-4 w-4" />
              Enviar pedido{esVentaExterna ? ` (${resumenPedido.total})` : resumenPedido.pending > 0 ? ` (${resumenPedido.pending} nuevas)` : ''}
            </button>}
          </>}
        </div>
      </div>
    </>
  );
}
