import { EstadoPedido } from '@/components/estado-pedido';
import { CheckSquare, NotebookPen, Square } from 'lucide-react';
import type { ProductoCocina, Unidades } from './tipos-cocina';
import { ControlCantidad } from './control-cantidad';
import { porPreparar } from './preparacion';

interface PropiedadesFilaProducto {
  elemento: ProductoCocina;
  seleccion: Unidades;
  confirmacionEnCurso: boolean;
  alCambiarSeleccion: (campo: 'regular' | 'upsize', valor: number) => void;
  alAlternarSeleccion: () => void;
}

export function FilaProducto({ elemento, seleccion, confirmacionEnCurso, alCambiarSeleccion, alAlternarSeleccion }: PropiedadesFilaProducto) {
  const fondoSeleccionado = elemento.yapaMemberId ? 'bg-menu-yapa/10 border-menu-yapa/25' : elemento.isComplimentary
    ? 'bg-menu-cortesia/10 border-menu-cortesia/25'
    : 'bg-menu-adicional/10 border-menu-adicional/25';
  const cantidadNormalSolicitada = elemento.quantity - elemento.upsizeQuantity;
  const { regular: normalesRestantes, upsize: agrandadosRestantes } = porPreparar(elemento);
  const totalmentePreparado = normalesRestantes === 0 && agrandadosRestantes === 0;
  const totalmenteEntregado =
    elemento.deliveredRegularQuantity === cantidadNormalSolicitada &&
    elemento.deliveredUpsizeQuantity === elemento.upsizeQuantity;
  const estado = totalmenteEntregado ? 'ENTREGADO' : totalmentePreparado ? 'LISTO' : elemento.status;
  const tonoCantidad = elemento.yapaMemberId ? 'bg-menu-yapa/15 text-menu-yapa'
    : elemento.isComplimentary ? 'bg-menu-cortesia/15 text-menu-cortesia' : 'bg-menu-adicional/15 text-menu-adicional';
  const unidadesSeleccionadas = seleccion.regular + seleccion.upsize;
  const productoRepetido = elemento.quantity > 1;

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 mb-1.5 transition ${totalmenteEntregado
        ? 'border-estado-entregado/25 bg-transparent'
        : unidadesSeleccionadas > 0 ? `border ${fondoSeleccionado}` : 'border-transparent bg-white/3'
        }`}
    >
      <div className="min-w-0">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <span className={`min-w-0 break-words text-base font-black ${totalmenteEntregado ? 'line-through text-slate-400' : 'text-white'}`}>
            {elemento.menuItem.name}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <span className={`rounded-xl px-2.5 py-1 text-center leading-none ${tonoCantidad}`}>
              <strong className="text-base font-black">{elemento.quantity}</strong>
              <span className="ml-1 text-[9px] font-bold uppercase">{elemento.quantity === 1 ? 'unidad' : 'unidades'}</span></span>
            <EstadoPedido estado={estado} soloIcono claseCss="h-8 w-8 justify-center rounded-lg" />
          </div>
        </div>
        {elemento.yapaMemberId && <p className="text-[11px] font-bold text-menu-yapa">Yapa</p>}
        {elemento.upsizeQuantity > 0 && <p className="text-[11px] font-bold text-[#fcd34d] mt-0.5">{elemento.upsizeQuantity} agrandado{elemento.upsizeQuantity !== 1 ? 's' : ''}</p>}
        {elemento.notes && (
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-yellow-400/80"><NotebookPen aria-hidden="true" className="h-3 w-3 shrink-0" /> {elemento.notes}</p>
        )}
      </div>

      {!totalmenteEntregado && (
        <div className="mt-2 grid gap-1.5">
          {productoRepetido && normalesRestantes > 0 && (
            <ControlCantidad
              etiqueta="Normales a enviar"
              valor={seleccion.regular}
              restante={normalesRestantes}
              confirmacionEnCurso={confirmacionEnCurso}
              alCambiar={(siguiente) => alCambiarSeleccion('regular', siguiente)}
            />
          )}
          {productoRepetido && agrandadosRestantes > 0 && (
            <ControlCantidad
              etiqueta="Agrandados a enviar"
              valor={seleccion.upsize}
              restante={agrandadosRestantes}
              confirmacionEnCurso={confirmacionEnCurso}
              alCambiar={(siguiente) => alCambiarSeleccion('upsize', siguiente)}
            />
          )}
          {!productoRepetido && !totalmentePreparado && (
            <button
              type="button"
              onClick={alAlternarSeleccion}
              disabled={confirmacionEnCurso}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-black transition ${unidadesSeleccionadas > 0
                ? 'border-[#C659A2]/50 bg-[#C659A2]/15 text-pink-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
            >
              {unidadesSeleccionadas > 0 ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
              {unidadesSeleccionadas > 0 ? 'Seleccionado' : 'Seleccionar listo'}
            </button>
          )}
          {productoRepetido && unidadesSeleccionadas > 0 && (
            <p className="text-right text-[10px] font-bold text-[#f0abfc]">{unidadesSeleccionadas} unidad{unidadesSeleccionadas !== 1 ? 'es' : ''} seleccionada{unidadesSeleccionadas !== 1 ? 's' : ''}</p>
          )}
        </div>
      )}
    </div>
  );
}
