import { EstadoPedido } from '@/components/estado-pedido';
import { ChevronDown, ChevronUp, ShoppingBag, Users } from 'lucide-react';
import type { ComandaCocina } from './tipos-cocina';
import type { PreparacionCocina } from './use-preparacion';
import { obtenerEtiquetaGrupo, esVentaExterna } from '@/lib/hora-estadia';
import { TarjetaComanda } from './tarjeta-comanda';

interface PropiedadesGrupoComandas {
  pedidosEstadia: ComandaCocina[];
  plegado: boolean;
  alAlternar: () => void;
  horaActual: number;
  preparacion: PreparacionCocina;
}

export function GrupoComandas({ pedidosEstadia, plegado, alAlternar, horaActual, preparacion }: PropiedadesGrupoComandas) {
  const estadia = pedidosEstadia[0].stay;
  const ventaExterna = esVentaExterna(estadia);
  const IconoGrupo = ventaExterna ? ShoppingBag : Users;
  const grupoCompletoListo = pedidosEstadia.every(
    (o) =>
      o.status === 'LISTO' ||
      o.items.every((i) => ['LISTO', 'ENTREGADO', 'CANCELADO'].includes(i.status)),
  );
  const totalElementosEnGrupo = pedidosEstadia
    .flatMap((o) => o.items)
    .reduce((suma, i) => suma + i.quantity, 0);

  return (
    <div
      className={`flex flex-col rounded-3xl border shadow-lg overflow-hidden transition-all duration-200 ${grupoCompletoListo
        ? 'border-estado-listo/30 bg-[#0c1824]'
        : 'border-white/10 bg-[#0d1628]'
        }`}
    >
      {/* Encabezado del grupo (Clic para desplegar / contraer) */}
      <div
        onClick={alAlternar}
        className="flex items-center justify-between gap-2 p-3 bg-white/[0.04] border-b border-white/8 cursor-pointer select-none hover:bg-white/[0.08] transition"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${grupoCompletoListo
              ? 'bg-estado-listo/20 text-estado-listo'
              : 'bg-[#C659A2]/20 text-[#C659A2]'
              }`}
          >
            <IconoGrupo aria-hidden="true" className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-black text-sm text-white truncate">
                {obtenerEtiquetaGrupo(estadia)}
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                {ventaExterna ? 'Venta externa' : `${estadia.peopleCount} ${estadia.peopleCount === 1 ? 'persona' : 'personas'}`}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              <span className="font-bold text-slate-300">
                {pedidosEstadia.length} {pedidosEstadia.length === 1 ? 'pedido' : 'pedidos'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <EstadoPedido estado={grupoCompletoListo ? 'LISTO' : 'EN_PREPARACION'}
            etiqueta={grupoCompletoListo ? 'Todo listo' : 'En cocina'} claseCss="rounded-full px-2 py-0.5 text-[9px] font-black uppercase" />
          <button
            type="button"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition"
            title={plegado ? 'Desplegar pedidos' : 'Contraer pedidos'}
          >
            {plegado ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Pedidos desplegables de esta estadía */}
      {!plegado ? (
        <div className="flex flex-col gap-3 p-3">
          {[...pedidosEstadia].sort((a, b) => a.batchNumber - b.batchNumber).map(pedido => (
            <TarjetaComanda key={pedido.id} pedido={pedido} horaActual={horaActual} preparacion={preparacion} />
          ))}
        </div>
      ) : (
        <div
          onClick={alAlternar}
          className="p-3 text-center text-xs text-slate-400 hover:text-slate-200 cursor-pointer bg-white/[0.02] border-t border-white/5 transition"
        >
          <span className="text-[11px] font-semibold">
            ▼ Ver {pedidosEstadia.length} {pedidosEstadia.length === 1 ? 'pedido' : 'pedidos'} ({totalElementosEnGrupo} productos)
          </span>
        </div>
      )}
    </div>
  );
}
