import { CheckCircle2, Coffee } from 'lucide-react';
import type { DatosProductoMenu } from './tipos-pedido';

interface PropiedadesTarjetaCortesia {
  elemento: DatosProductoMenu;
  cantidad: number;
  agregando: boolean;
  grupoSeleccionado: boolean;
  cortesiasDisponibles: number;
  alAgregar?: () => void;
}

export function TarjetaCortesia({ elemento, cantidad, agregando, grupoSeleccionado, cortesiasDisponibles, alAgregar }: PropiedadesTarjetaCortesia) {
  return (
    <div
      className="flex flex-col justify-between rounded-2xl border border-white/8 bg-white/4 overflow-hidden hover:border-white/15 hover:bg-white/7 transition group shadow-sm"
    >
      {/* Imagen si existe */}
      {elemento.imageUrl && (
        <div className="relative w-full aspect-[16/9] bg-[#0b1220] overflow-hidden">
          {/* Las URL de imagen vienen de la base de datos: no se pueden
              predeclarar en next.config, por eso se usa <img>. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={elemento.imageUrl}
            alt={elemento.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
          {cantidad > 0 && (
            <span className="absolute top-1.5 right-1.5 text-[10px] font-black px-1.5 py-0.5 rounded-full bg-menu-cortesia text-slate-950 shadow">
              ×{cantidad}
            </span>
          )}
        </div>
      )}

      <div className="p-2.5 flex flex-col flex-1 justify-between gap-2">
        <div>
          <div className="flex items-start justify-between gap-1">
            <p className="text-xs font-black text-white leading-snug line-clamp-2" title={elemento.name}>
              {elemento.name}
            </p>
            {!elemento.imageUrl && cantidad > 0 && (
              <span className="shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded-full bg-menu-cortesia/15 text-menu-cortesia border border-menu-cortesia/30">
                ×{cantidad}
              </span>
            )}
          </div>
          {elemento.description && (
            <p className="text-[10px] text-slate-400 mt-0.5 leading-snug line-clamp-2" title={elemento.description}>
              {elemento.description}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={alAgregar}
          disabled={!alAgregar || agregando || (grupoSeleccionado && cortesiasDisponibles === 0)}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed ${grupoSeleccionado && cortesiasDisponibles === 0
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 opacity-60'
            : 'border-[#C659A2]/30 bg-[#C659A2]/20 text-[#e87fd0] hover:bg-[#C659A2]/35'
            }`}
          title={
            !alAgregar
              ? 'Vista previa'
              : !grupoSeleccionado
              ? 'Selecciona un grupo primero'
              : cortesiasDisponibles === 0
                ? 'Todas las cortesías ya fueron pedidas'
                : `Agregar como cortesía (${cortesiasDisponibles} disponibles)`
          }
        >
          {grupoSeleccionado && cortesiasDisponibles === 0 ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Pedida</span>
            </>
          ) : (
            <>
              <Coffee className="h-3.5 w-3.5" />
              <span>
                Agregar{grupoSeleccionado ? ` (${cortesiasDisponibles})` : ''}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
