import type { ReactNode } from 'react';
import { Archive, Edit3, Power, RotateCcw, Trash2 } from 'lucide-react';
import type { ProductoCatalogo } from './editor-producto';

export const estiloBotonCatalogo = 'inline-flex size-8 shrink-0 items-center justify-center rounded-lg border';

export function PrecioProducto({ producto }: { producto: ProductoCatalogo }) {
  const precio = producto.isAdditional && producto.price !== null ? `Bs ${producto.price.toFixed(2)}`
    : producto.isComplimentary ? 'Incluido (Bs 0)' : '—';
  return (
    <span className={`text-[11px] font-semibold leading-4 tabular-nums ${producto.isAdditional ? 'text-emerald-300' : 'text-slate-400'}`}>
      {precio}
    </span>
  );
}

export function MiniaturaProducto({ producto }: { producto: ProductoCatalogo }) {
  const base = 'size-10 shrink-0 rounded-xl border border-white/10 bg-white/5';
  return producto.imageUrl ? (
    // La URL de la imagen viene del catálogo.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={producto.imageUrl} loading="lazy" alt="" className={`${base} object-cover`} />
  ) : (
    <span aria-hidden="true" className={`${base} flex items-center justify-center text-sm font-bold text-slate-400`}>
      {producto.name.charAt(0).toUpperCase()}
    </span>
  );
}

const ColorDisponibilidad = {
  active: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/35 ring-inset hover:bg-emerald-500/30',
  inactive: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/30 ring-inset hover:bg-rose-500/25',
};

export function accionArchivoProducto(producto: ProductoCatalogo, alArchivar: () => Promise<void>, alEliminar: () => Promise<void>) {
  if (producto.isArchived) {
    return { Icon: RotateCcw, label: 'Desarchivar producto', color: 'bg-purple-500/10 text-purple-300 hover:bg-purple-500/25', run: alArchivar };
  }
  if (producto.canDelete) {
    return { Icon: Trash2, label: 'Eliminar producto', color: 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/25', run: alEliminar };
  }
  return { Icon: Archive, label: 'Archivar producto', color: 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/25', run: alArchivar };
}

function AccionProducto({ etiqueta, titulo = etiqueta, alPulsar, children: contenido, color, deshabilitado, expandido, controles, pulsado }: {
  etiqueta: string;
  titulo?: string;
  alPulsar: () => void;
  children: ReactNode;
  color: string;
  deshabilitado?: boolean;
  expandido?: boolean;
  controles?: string;
  pulsado?: boolean;
}) {
  return (
    <button type="button" aria-label={etiqueta} title={titulo} aria-expanded={expandido} aria-pressed={pulsado}
      aria-controls={controles} disabled={deshabilitado} onClick={alPulsar}
      className={`${estiloBotonCatalogo} border-transparent transition disabled:opacity-40 ${color}`}>
      {contenido}
    </button>
  );
}

export function AccionesProducto({ producto, editando, idFormulario, ocupado, alEditar, alAlternar, alEjecutar, accion }: {
  producto: ProductoCatalogo;
  editando: boolean;
  idFormulario: string;
  ocupado: boolean;
  alEditar: () => void;
  alAlternar: () => void;
  alEjecutar: () => void;
  accion: ReturnType<typeof accionArchivoProducto>;
}) {
  const { isAvailable: disponible } = producto;
  return (
    <div className="flex shrink-0 justify-center gap-1">
      {!producto.isArchived && (
        <>
          <AccionProducto etiqueta="Editar producto" alPulsar={alEditar} deshabilitado={ocupado || editando}
            expandido={editando} controles={editando ? idFormulario : undefined} color="bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white">
            <Edit3 aria-hidden="true" className="size-4" />
          </AccionProducto>
          <AccionProducto etiqueta="Disponible en el menú" titulo={disponible ? 'Desactivar en el menú' : 'Activar en el menú'}
            pulsado={disponible} alPulsar={alAlternar} deshabilitado={ocupado || editando}
            color={disponible ? ColorDisponibilidad.active : ColorDisponibilidad.inactive}>
            <Power aria-hidden="true" className="size-4" />
          </AccionProducto>
        </>
      )}
      <AccionProducto etiqueta={accion.label} alPulsar={alEjecutar} deshabilitado={ocupado || editando} color={accion.color}>
        <accion.Icon aria-hidden="true" className="size-4" />
      </AccionProducto>
    </div>
  );
}
