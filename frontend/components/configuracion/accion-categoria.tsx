import { useState, type FormEvent } from 'react';
import { Archive, ArrowRightLeft, RotateCcw, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { CategoriaMenu } from '@/lib/catalogo';
import { getErrorMessage } from '@/lib/errors';

export const categoriasUrl = '/settings/categories';

export type CambioCategoria =
  | { action: 'save'; category: CategoriaMenu }
  | { action: 'archive'; category: CategoriaMenu; destination: CategoriaMenu | null; movedProductIds: number[] }
  | { action: 'remove'; id: string };

export type AccionCategoria = 'archive' | 'restore' | 'remove';

export function ConfirmarAccionCategoria({ action, category, count, destinations, onCancel, onDone }: {
  action: AccionCategoria;
  category: CategoriaMenu;
  count: number;
  destinations: CategoriaMenu[];
  onCancel: () => void;
  onDone: (change: CambioCategoria) => void;
}) {
  const [destinationId, setDestinationId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const move = action === 'archive' && count > 0;
  const styles = {
    archive: { Icon: move ? ArrowRightLeft : Archive, title: move ? 'Mover productos y archivar' : 'Archivar categoría', tone: 'bg-amber-400 text-slate-950 hover:bg-amber-300' },
    restore: { Icon: RotateCcw, title: 'Restaurar categoría', tone: 'bg-violet-600 text-white hover:bg-violet-500' },
    remove: { Icon: Trash2, title: 'Eliminar definitivamente', tone: 'bg-rose-600 text-white hover:bg-rose-500' },
  };
  const { Icon, title, tone } = styles[action];
  const itemCount = count === 1 ? '1 producto' : `${count} productos`;

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (move && !destinationId)) return;
    setBusy(true);
    setError('');
    const url = `${categoriasUrl}/${encodeURIComponent(category.id)}`;
    try {
      switch (action) {
        case 'archive': {
          const result = await apiFetch<Omit<Extract<CambioCategoria, { action: 'archive' }>, 'action'>>(`${url}/archive`, {
            method: 'PATCH', body: JSON.stringify({ expectedProductCount: count, destinationId: move ? destinationId : undefined }),
          });
          onDone({ action, ...result });
          break;
        }
        case 'restore': {
          const category = await apiFetch<CategoriaMenu>(`${url}/restore`, { method: 'PATCH' });
          onDone({ action: 'save', category });
          break;
        }
        case 'remove': {
          const { id } = await apiFetch<{ id: string }>(url, { method: 'DELETE' });
          onDone({ action, id });
          break;
        }
      }
    } catch (error) {
      setError(getErrorMessage(error, 'No se pudo completar la acción'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form aria-label={`${title} «${category.name}»`} onSubmit={confirm}
      className="space-y-3 rounded-xl border border-white/15 bg-[#09101c] p-3">
      <h4 className="flex items-center gap-2 break-words text-sm font-bold text-white">
        <Icon aria-hidden="true" className="h-4 w-4 shrink-0" /> {title}
      </h4>
      <p className="break-words text-xs text-slate-300">
        {move
          ? `Se moverán ${itemCount} de «${category.name}» a la categoría elegida. Los productos disponibles aparecerán ahí en el menú del mesero.`
          : action === 'archive'
            ? `«${category.name}» dejará de aparecer al elegir una categoría. Podrás restaurarla más tarde.`
            : action === 'restore'
              ? `«${category.name}» volverá a estar disponible para asignar productos.`
              : `«${category.name}» se eliminará de forma permanente.`}
      </p>
      {move && (destinations.length ? (
        <label className="block space-y-1 text-xs font-semibold text-slate-300">
          <span>Categoría de destino</span>
          <select required value={destinationId} disabled={busy}
            onChange={(event) => { setDestinationId(event.target.value); setError(''); }}
            className="w-full rounded-lg border border-white/15 bg-[#111a2e] px-3 py-2 text-sm text-white sm:max-w-sm">
            <option value="" disabled>Selecciona una categoría activa</option>
            {destinations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      ) : <p className="text-xs text-amber-200">Crea o restaura otra categoría para mover los productos.</p>)}
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={busy} onClick={onCancel}
          className="rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-50">Cancelar</button>
        <button type="submit" disabled={busy || (move && !destinationId)}
          className={`rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-40 ${tone}`}>
          {busy ? 'Aplicando…' : title}
        </button>
      </div>
    </form>
  );
}
