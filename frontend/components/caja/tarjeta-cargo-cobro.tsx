import { Minus, Plus } from 'lucide-react';

interface PropiedadesTarjetaCargoCobro {
  nombre: string;
  etiqueta: string;
  pendiente: number;
  seleccionado: number;
  precioUnitario: number;
  maximoSeleccionable?: number;
  alCambiar?: (cantidad: number) => void;
  estado?: string;
}

export function TarjetaCargoCobro({
  nombre, etiqueta, pendiente, seleccionado, precioUnitario, maximoSeleccionable = pendiente, alCambiar, estado,
}: PropiedadesTarjetaCargoCobro) {
  const multiple = pendiente > 1;
  const restante = pendiente - seleccionado;
  const subtotal = precioUnitario * seleccionado;
  const estadoSeleccion = multiple
    ? restante > 0 ? `${restante} pendiente${restante === 1 ? '' : 's'}` : 'Todos seleccionados'
    : estado;
  const claseControl = 'flex size-6 items-center justify-center rounded bg-white/8 text-slate-200 enabled:cursor-pointer enabled:hover:bg-white/15 disabled:opacity-35';

  return (
    <div className={`relative flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
      seleccionado > 0 ? 'border-amber-500/40 bg-amber-500/10' : 'border-white/10 bg-white/4'
    }`}>
      {alCambiar && maximoSeleccionable > 0 && (
        <button
          type="button"
          aria-label={etiqueta}
          aria-pressed={seleccionado > 0}
          onClick={() => alCambiar(seleccionado > 0 ? 0 : maximoSeleccionable)}
          className="absolute inset-0 cursor-pointer rounded-xl hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-amber-400"
        />
      )}
      <div className="pointer-events-none relative min-w-0">
        <p className="break-words text-xs font-bold text-white">{nombre}</p>
        {estadoSeleccion && (
          <p className="mt-0.5 text-[11px] text-slate-300" aria-live="polite">{estadoSeleccion}</p>
        )}
      </div>
      <div className="pointer-events-none relative flex shrink-0 flex-col items-end gap-1">
        {multiple && (
          <div className="pointer-events-auto flex items-center gap-0.5 rounded-md border border-white/10 bg-[#0b1220] p-0.5">
            <button type="button" onClick={() => alCambiar?.(seleccionado - 1)} disabled={!alCambiar || seleccionado === 0}
              aria-label={`Quitar una unidad · ${etiqueta}`} className={claseControl}>
              <Minus aria-hidden="true" className="size-3" />
            </button>
            <span className="min-w-4 text-center text-xs font-bold tabular-nums text-white">{seleccionado}</span>
            <button type="button" onClick={() => alCambiar?.(seleccionado + 1)} disabled={!alCambiar || seleccionado >= maximoSeleccionable}
              aria-label={`Sumar una unidad · ${etiqueta}`} className={claseControl}>
              <Plus aria-hidden="true" className="size-3" />
            </button>
          </div>
        )}
        <span className="pointer-events-none text-xs font-bold tabular-nums text-amber-200">
          Bs. {subtotal.toFixed(2)}
        </span>
      </div>
    </div>
  );
}
