import { useState, type FormEvent } from 'react';
import { Archive, ArrowRightLeft, RotateCcw, Trash2 } from 'lucide-react';
import { consultarApi } from '@/lib/cliente-api';
import type { CategoriaMenu } from '@/lib/catalogo';
import { obtenerMensajeError } from '@/lib/errores';

export const categoriasUrl = '/settings/categories';

export type CambioCategoria =
  | { action: 'save'; category: CategoriaMenu }
  | { action: 'archive'; category: CategoriaMenu; destination: CategoriaMenu | null; movedProductIds: number[] }
  | { action: 'remove'; id: string };

export type AccionCategoria = 'archive' | 'restore' | 'remove';

export function ConfirmarAccionCategoria({ accion, categoria: categoriaLocal, cantidad, destinos, alCancelar, alFinalizar }: {
  accion: AccionCategoria;
  categoria: CategoriaMenu;
  cantidad: number;
  destinos: CategoriaMenu[];
  alCancelar: () => void;
  alFinalizar: (cambiar: CambioCategoria) => void;
}) {
  const [idDestino, establecerIdDestino] = useState('');
  const [ocupado, establecerOcupado] = useState(false);
  const [error, establecerError] = useState('');
  const mover = accion === 'archive' && cantidad > 0;
  const estilos = {
    archive: { Icon: mover ? ArrowRightLeft : Archive, title: mover ? 'Mover productos y archivar' : 'Archivar categoría', tone: 'bg-amber-400 text-slate-950 hover:bg-amber-300' },
    restore: { Icon: RotateCcw, title: 'Restaurar categoría', tone: 'bg-violet-600 text-white hover:bg-violet-500' },
    remove: { Icon: Trash2, title: 'Eliminar definitivamente', tone: 'bg-rose-600 text-white hover:bg-rose-500' },
  };
  const { Icon: IconoComponente, title: titulo, tone: tono } = estilos[accion];
  const cantidadElementos = cantidad === 1 ? '1 producto' : `${cantidad} productos`;

  async function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado || (mover && !idDestino)) return;
    establecerOcupado(true);
    establecerError('');
    const url = `${categoriasUrl}/${encodeURIComponent(categoriaLocal.id)}`;
    try {
      switch (accion) {
        case 'archive': {
          const resultado = await consultarApi<Omit<Extract<CambioCategoria, { action: 'archive' }>, 'action'>>(`${url}/archive`, {
            method: 'PATCH', body: JSON.stringify({ expectedProductCount: cantidad, destinationId: mover ? idDestino : undefined }),
          });
          alFinalizar({ action: accion, ...resultado });
          break;
        }
        case 'restore': {
          const categoria = await consultarApi<CategoriaMenu>(`${url}/restore`, { method: 'PATCH' });
          alFinalizar({ action: 'save', category: categoria });
          break;
        }
        case 'remove': {
          const { id } = await consultarApi<{ id: string }>(url, { method: 'DELETE' });
          alFinalizar({ action: accion, id });
          break;
        }
      }
    } catch (error) {
      establecerError(obtenerMensajeError(error, 'No se pudo completar la acción'));
    } finally {
      establecerOcupado(false);
    }
  }

  return (
    <form aria-label={`${titulo} «${categoriaLocal.name}»`} onSubmit={confirmar}
      className="space-y-3 rounded-xl border border-white/15 bg-[#09101c] p-3">
      <h4 className="flex items-center gap-2 break-words text-sm font-bold text-white">
        <IconoComponente aria-hidden="true" className="h-4 w-4 shrink-0" /> {titulo}
      </h4>
      <p className="break-words text-xs text-slate-300">
        {mover
          ? `Se moverán ${cantidadElementos} de «${categoriaLocal.name}» a la categoría elegida. Los productos disponibles aparecerán ahí en el menú del mesero.`
          : accion === 'archive'
            ? `«${categoriaLocal.name}» dejará de aparecer al elegir una categoría. Podrás restaurarla más tarde.`
            : accion === 'restore'
              ? `«${categoriaLocal.name}» volverá a estar disponible para asignar productos.`
              : `«${categoriaLocal.name}» se eliminará de forma permanente.`}
      </p>
      {mover && (destinos.length ? (
        <label className="block space-y-1 text-xs font-semibold text-slate-300">
          <span>Categoría de destino</span>
          <select required value={idDestino} disabled={ocupado}
            onChange={(evento) => { establecerIdDestino(evento.target.value); establecerError(''); }}
            className="w-full rounded-lg border border-white/15 bg-[#111a2e] px-3 py-2 text-sm text-white sm:max-w-sm">
            <option value="" disabled>Selecciona una categoría activa</option>
            {destinos.map(({ id, name: nombre }) => <option key={id} value={id}>{nombre}</option>)}
          </select>
        </label>
      ) : <p className="text-xs text-amber-200">Crea o restaura otra categoría para mover los productos.</p>)}
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={ocupado} onClick={alCancelar}
          className="rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-50">Cancelar</button>
        <button type="submit" disabled={ocupado || (mover && !idDestino)}
          className={`rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-40 ${tono}`}>
          {ocupado ? 'Aplicando…' : titulo}
        </button>
      </div>
    </form>
  );
}
