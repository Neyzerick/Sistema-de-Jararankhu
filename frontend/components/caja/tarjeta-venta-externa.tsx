import { Banknote, Coffee, ShoppingBag, Trash2 } from 'lucide-react';
import { obtenerReferenciaVentaExterna, obtenerEtiquetaGrupo } from '@/lib/hora-estadia';
import type { EstadiaPendiente } from './modal-cobro';

interface PropiedadesTarjetaVentaExterna {
  estadia: EstadiaPendiente;
  alCobrar: (estadia: EstadiaPendiente) => void;
  esAdministrador?: boolean;
  alEliminarEstadia?: (estadia: EstadiaPendiente) => void;
}

export function TarjetaVentaExterna({
  estadia,
  alCobrar,
  esAdministrador = false,
  alEliminarEstadia,
}: PropiedadesTarjetaVentaExterna) {
  const referencia = obtenerReferenciaVentaExterna(estadia.clientName);
  const pedidosPendientes = (estadia.additionalOrders || []).filter((o) => !o.isPaid);
  const cobrada = estadia.paymentStatus === 'PAGADO';
  const productos = cobrada ? estadia.additionalOrders ?? [] : pedidosPendientes;
  const subtotalProductos = pedidosPendientes.reduce((suma, elemento) => suma + (elemento.unitPrice || 0) * (elemento.quantity || 1), 0);

  return (
    <div
      className="jar-enter flex flex-col justify-between overflow-hidden rounded-[1.6rem] border border-emerald-500/40 bg-gradient-to-b from-[#11242e]/90 to-[#0e1b29]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)] ring-1 ring-emerald-500/20"
    >
      {/* Cabecera Venta Externa */}
      <div className="border-b border-white/8 bg-[#0b1b1f]/70 px-5 py-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                <ShoppingBag className="h-4 w-4" />
              </span>
              <div>
                <h5 className="truncate text-3xl font-black text-white">
                  {obtenerEtiquetaGrupo(estadia)}
                </h5>
              </div>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1 font-bold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-md border border-emerald-500/30">
                Venta externa
              </span>
              {referencia && <span className="truncate">Referencia · {referencia}</span>}
            </div>
          </div>

          <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[12px] font-bold text-emerald-300">
            1 pers.
          </span>
        </div>

        {estadia.notes && !estadia.notes.includes('VENTA_EXTERNA') && (
          <div className="mt-2 text-xs text-slate-300 bg-white/5 px-2.5 py-1 rounded-lg border border-white/5">
            Nota: {estadia.notes}
          </div>
        )}
      </div>

      {/* Cuerpo Venta Externa */}
      <div className="p-5 space-y-4">
        <div className="space-y-2 rounded-2xl border border-white/8 bg-[#0b1220]/70 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
              Productos de Cafetería ({productos.length}):
            </span>
          </div>

          {productos.length > 0 ? (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {productos.map((elemento) => (
                <div key={elemento.id} className="flex items-center justify-between gap-2 text-xs py-1.5 px-2 rounded-lg bg-white/5 border border-white/5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Coffee className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span className="font-semibold text-white truncate">{elemento.name}</span>
                    <span className="text-[10px] text-slate-400">x{cobrada ? elemento.totalQuantity : elemento.quantity}</span>
                  </div>
                  {!cobrada && <span className="font-mono font-bold text-emerald-300 shrink-0">
                    Bs {Number((elemento.unitPrice || 0) * elemento.quantity).toFixed(2)}
                  </span>}
                </div>
              ))}
            </div>
          ) : (
            <div className="py-4 text-center text-xs text-slate-400">
              No hay productos cargados en este pedido todavía.
            </div>
          )}

          {cobrada ? <p className="text-sm font-bold text-emerald-300">Cobrada · Pendiente de entrega</p> :
          <div className="pt-2 border-t border-white/8 flex justify-between items-center text-xs">
            <span className="text-slate-400 font-bold">Total a cobrar:</span>
            <span className="font-mono font-black text-emerald-400 text-sm">
              Bs {subtotalProductos.toFixed(2)}
            </span>
          </div>}
        </div>

        {/* Botón de cobro venta externa y eliminar para admin */}
        {!cobrada && <div className="pt-2 border-t border-white/8 flex items-center gap-2">
          <button
            type="button"
            onClick={() => alCobrar(estadia)}
            className="flex-1 min-w-0 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-[#34d399] py-2.5 px-4 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-[0.99] cursor-pointer"
          >
            <Banknote className="h-4 w-4 text-white shrink-0" />
            <span className="truncate">Cobrar Venta Externa (Bs {subtotalProductos.toFixed(2)})</span>
          </button>
          {esAdministrador && (
            <button
              type="button"
              onClick={() => alEliminarEstadia?.(estadia)}
              title="Eliminar venta externa (Solo Administrador)"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/20 hover:border-rose-500/50 hover:text-white shrink-0 cursor-pointer"
            >
              <Trash2 className="h-4 w-4 text-rose-400" />
              <span className="hidden sm:inline">Eliminar</span>
            </button>
          )}
        </div>}
      </div>
    </div>
  );
}
