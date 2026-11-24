import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import type { DatosProductoPedido, EdicionProducto } from './tipos-pedido';

interface PropiedadesModalEditarProducto {
  elemento: DatosProductoPedido;
  cortesiasDisponibles: number;
  alCerrar: () => void;
  alGuardar: (elemento: DatosProductoPedido, formulario: EdicionProducto) => Promise<string | undefined>;
}

export function ModalEditarProducto({ elemento, cortesiasDisponibles, alCerrar, alGuardar }: PropiedadesModalEditarProducto) {
  const [formularioEdicion, establecerEditarFormulario] = useState<EdicionProducto>({
    quantity: elemento.quantity,
    upsizeQuantity: elemento.upsizeQuantity,
    notes: elemento.notes || '',
  });
  const [guardando, establecerGuardando] = useState(false);
  const [error, establecerError] = useState<string>();
  const esCortesia = elemento.isComplimentary && !elemento.yapaMemberId;
  const cantidadMaxima = esCortesia ? Math.min(20, elemento.quantity + cortesiasDisponibles) : 20;
  const superaCupo = formularioEdicion.quantity > cantidadMaxima;

  async function guardar() {
    if (guardando || superaCupo) return;
    establecerGuardando(true);
    try {
      establecerError(await alGuardar(elemento, formularioEdicion));
    } finally {
      establecerGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm bg-[#1e2d45] rounded-3xl border border-slate-600/40 shadow-2xl p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-sm font-black text-white">Editar Ítem del Pedido</h3>
            <p className="text-xs text-slate-400 mt-0.5">{elemento.menuItem.name}</p>
          </div>
          <button
            type="button"
            onClick={alCerrar}
            disabled={guardando}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white/5 hover:text-slate-300"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cantidad */}
        {!elemento.yapaMemberId && <div>
          <label className="block text-xs font-bold text-slate-400 mb-2">Cantidad</label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => establecerEditarFormulario(f => {
                const cantidad = Math.max(1, f.quantity - 1);
                return { ...f, quantity: cantidad, upsizeQuantity: Math.min(f.upsizeQuantity, cantidad) };
              })}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/8 text-white transition hover:bg-white/15"
              aria-label="Restar uno"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="text-xl font-black text-white w-8 text-center">{formularioEdicion.quantity}</span>
            <button
              type="button"
              onClick={() => establecerEditarFormulario(f => ({ ...f, quantity: Math.min(cantidadMaxima, f.quantity + 1) }))}
              disabled={formularioEdicion.quantity >= cantidadMaxima || guardando}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/8 text-white transition hover:bg-white/15 disabled:opacity-40"
              aria-label="Sumar uno"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          {esCortesia && (
            <p className="mt-2 text-xs text-slate-300" aria-live="polite">
              Puedes guardar hasta {cantidadMaxima} {cantidadMaxima === 1 ? 'unidad' : 'unidades'} de esta cortesía.
              {superaCupo && ' Reduce la cantidad para guardar.'}
            </p>
          )}
        </div>}

        {esCortesia && ['FRAPPE', 'BEBIDA_FRIA'].includes(elemento.menuItem.category) && (
          <div>
            <label className="block text-xs font-bold text-slate-400 mb-1.5">
              Agrandados <span className="text-[#fcd34d]">(+ Bs {Number(elemento.upsizeUnitPrice || 4).toFixed(2)} c/u)</span>
            </label>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => establecerEditarFormulario((f) => ({ ...f, upsizeQuantity: Math.max(0, f.upsizeQuantity - 1) }))} className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/8 text-white transition hover:bg-white/15" aria-label="Restar agrandado"><Minus className="h-4 w-4" /></button>
              <span className="text-xl font-black text-[#fcd34d] w-8 text-center">{formularioEdicion.upsizeQuantity}</span>
              <button type="button" onClick={() => establecerEditarFormulario((f) => ({ ...f, upsizeQuantity: Math.min(f.quantity, f.upsizeQuantity + 1) }))} className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fbbf24]/15 text-[#fcd34d] transition hover:bg-[#fbbf24]/25" aria-label="Sumar agrandado"><Plus className="h-4 w-4" /></button>
              <span className="text-[10px] text-slate-500">de {formularioEdicion.quantity} bebida(s)</span>
            </div>
          </div>
        )}

        {/* Notas */}
        <div>
          <label className="block text-xs font-bold text-slate-400 mb-1">
            Nota especial (opcional)
          </label>
          <textarea
            placeholder="Instrucción especial para cocina..."
            value={formularioEdicion.notes}
            onChange={(e) => establecerEditarFormulario((f) => ({ ...f, notes: e.target.value }))}
            rows={2}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none resize-none"
          />
        </div>

        {/* Botones */}
        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
        <div className="flex gap-3 pt-2">
          <button
            onClick={alCerrar}
            disabled={guardando}
            className="flex-1 py-2.5 rounded-xl bg-white/8 text-slate-300 text-xs font-bold hover:bg-white/15 transition"
          >
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={guardando || superaCupo}
            className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#086CA2] to-[#C659A2] text-white text-xs font-black shadow-md hover:opacity-90 transition disabled:opacity-40"
          >
            Guardar Cambios
          </button>
        </div>
      </div>
    </div>
  );
}
