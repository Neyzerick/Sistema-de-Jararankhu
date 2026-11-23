import { GlassWater, Plus } from 'lucide-react';
import type { MenuItemData } from './tipos-pedido';

interface Props {
  item: MenuItemData;
  cantidad: number;
  agregando: boolean;
  grupoSeleccionado: boolean;
  onAgregar?: () => void;
  vistaPrevia?: boolean;
  yapa?: boolean;
}

export function TarjetaAdicional({ item, cantidad, agregando, grupoSeleccionado, onAgregar, vistaPrevia, yapa }: Props) {
  return (
    <div
      className="flex flex-col rounded-2xl border border-white/10 bg-white/4 overflow-hidden hover:border-white/20 hover:bg-white/7 transition shadow-sm group"
    >
      {/* Imagen del producto */}
      <div className="relative w-full aspect-[4/3] bg-[#0b1220] overflow-hidden">
        {item.imageUrl ? (
          // URL dinámica desde la base de datos; se mantiene <img> a propósito.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
              (e.target as HTMLImageElement).parentElement!.classList.add('flex', 'items-center', 'justify-center');
            }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-slate-600">
            <GlassWater className="h-10 w-10 opacity-40" />
          </div>
        )}
        {/* Badge de cantidad en el pedido */}
        {cantidad > 0 && (
          <span className={`absolute top-2 right-2 text-[11px] font-black px-2 py-0.5 rounded-full text-slate-950 shadow-lg ${yapa ? 'bg-menu-yapa' : 'bg-menu-adicional'}`}>
            ×{cantidad}
          </span>
        )}
      </div>

      {/* Info del producto */}
      <div className="flex flex-col flex-1 p-3 gap-2">
        <div className="flex-1">
          <p className="text-xs font-black text-white leading-snug line-clamp-2" title={item.name}>
            {item.name}
          </p>
          {item.description && (
            <p className="text-[10px] text-slate-400 mt-0.5 leading-snug line-clamp-2">
              {item.description}
            </p>
          )}
        </div>

        {/* Precio + botón agregar */}
        {(onAgregar || vistaPrevia) && <div className="flex items-center justify-between gap-2 mt-auto pt-2 border-t border-white/5">
          <span className={`text-sm font-black ${yapa ? 'text-menu-yapa' : 'text-menu-adicional'}`}>
            {yapa ? 'Bs. 0.00' : `Bs. ${item.price == null ? '—' : Number(item.price).toFixed(2)}`}
          </span>
          <button
            type="button"
            onClick={onAgregar}
            disabled={!onAgregar || agregando}
            className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black shadow transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 ${yapa
              ? 'bg-menu-yapa text-slate-950' : 'bg-gradient-to-r from-[#086CA2] to-[#0a5d9b] text-white'}`}
            aria-label={yapa ? `Agregar Yapita de ${item.name}` : undefined}
            title={vistaPrevia ? 'Vista previa' : !grupoSeleccionado ? 'Selecciona un grupo primero' : 'Agregar al pedido'}
          >
            {agregando ? (
              <span className="animate-spin">↻</span>
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
          </button>
        </div>}
      </div>
    </div>
  );
}
