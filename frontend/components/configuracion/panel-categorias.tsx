import { useState, type FormEvent } from 'react';
import { Archive, ArrowRightLeft, Pencil, Plus, RotateCcw, Search, Tags, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { CategoriaMenu } from '@/lib/catalogo';
import { getErrorMessage } from '@/lib/errors';
import { categoriasUrl, ConfirmarAccionCategoria, type AccionCategoria, type CambioCategoria } from './accion-categoria';
import { OpcionesFiltro } from './opciones-filtro';

function FormularioCategoria({ category, onCancel, onSaved }: {
  category?: CategoriaMenu;
  onCancel: () => void;
  onSaved: (category: CategoriaMenu) => void;
}) {
  const [name, setName] = useState(category?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cleaned = name.normalize('NFC').trim().replace(/\s+/gu, ' ');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !cleaned || cleaned === category?.name) return;
    setBusy(true);
    setError('');
    try {
      const url = category ? `${categoriasUrl}/${encodeURIComponent(category.id)}` : categoriasUrl;
      const saved = await apiFetch<CategoriaMenu>(url, {
        method: category ? 'PATCH' : 'POST',
        body: JSON.stringify({ name: cleaned }),
      });
      onSaved(saved);
    } catch (error) {
      setError(getErrorMessage(error, 'No se pudo guardar la categoría'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form aria-label={category ? `Editar ${category.name}` : 'Nueva categoría'}
      className="space-y-2 rounded-xl border border-violet-400/45 bg-violet-500/10 p-3" onSubmit={save}>
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-slate-300">Nombre de la categoría</span>
        <input required maxLength={80} value={name} disabled={busy}
          onChange={(event) => { setName(event.target.value); setError(''); }}
          className="w-full rounded-lg border bg-[#09101c] px-3 py-2 text-sm text-white" />
      </label>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={busy} onClick={onCancel}
          className="rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-50">Cancelar</button>
        <button type="submit" disabled={busy || !cleaned || cleaned === category?.name}
          className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40">
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}

const vistas = [
  { value: 'active', label: 'Activas', Icon: Tags },
  { value: 'archived', label: 'Archivadas', Icon: Archive },
] as const;

export function PanelCategorias({ categories, productCounts, onChange }: {
  categories: CategoriaMenu[];
  productCounts: ReadonlyMap<string, { total: number; available: number }>;
  onChange: (change: CambioCategoria) => void;
}) {
  const [editing, setEditing] = useState<{ action: 'new' } | { action: 'edit' | AccionCategoria; id: string } | null>(null);
  const [view, setView] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const term = search.trim().toLocaleLowerCase('es');
  const visible = categories.filter((category) =>
    category.isArchived === (view === 'archived') && category.name.toLocaleLowerCase('es').includes(term));
  const active = categories.filter((category) => !category.isArchived);
  const button = 'inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors disabled:opacity-40';

  function startEditing(selection: NonNullable<typeof editing>) {
    setNotice('');
    setEditing(selection);
  }

  function completed(change: CambioCategoria, message: string) {
    onChange(change);
    setEditing(null);
    setNotice(message);
  }

  function saved(category: CategoriaMenu) {
    completed({ action: 'save', category }, `«${category.name}» se guardó correctamente.`);
  }

  return (
    <section aria-label="Categorías del menú" className="space-y-3 rounded-2xl border border-white/8 bg-[#111a2e]/90 p-3 sm:p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <Tags aria-hidden="true" className="h-4 w-4 text-violet-300" /> Categorías del menú
        </h3>
        <button type="button" disabled={editing !== null} onClick={() => { setView('active'); setSearch(''); startEditing({ action: 'new' }); }}
          className="flex items-center gap-2 rounded-xl bg-violet-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40">
          <Plus aria-hidden="true" className="h-4 w-4" /> Nueva categoría
        </button>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <OpcionesFiltro label="Estado de la categoría" value={view} options={[...vistas]}
          onChange={(next) => {
            if (next === view) return;
            setEditing(null);
            setNotice('');
            setView(next);
          }} />
        <label className="flex min-w-0 flex-[1_1_13rem] items-center gap-2 rounded-xl bg-[#09101c] px-3 py-2 text-sm focus-within:bg-[#17233b]">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
          <input type="search" aria-label="Buscar categorías" placeholder="Buscar categoría"
            className="min-w-0 w-full bg-transparent! text-slate-100 shadow-none! focus:outline-hidden"
            value={search} disabled={editing !== null} onChange={(event) => setSearch(event.target.value)} />
        </label>
      </div>
      {notice && <p role="status" className="text-xs text-emerald-300">{notice}</p>}
      {editing?.action === 'new' && <FormularioCategoria onCancel={() => setEditing(null)} onSaved={saved} />}
      {visible.length === 0 ? <p className="py-4 text-center text-sm text-slate-400">
        {term ? 'No hay categorías para esa búsqueda.' : view === 'archived' ? 'Aún no hay categorías archivadas.' : 'Aún no hay categorías activas.'}
      </p> : (
        <ul className="grid gap-2">
          {visible.map((category) => {
            const { total, available } = productCounts.get(category.id) ?? { total: 0, available: 0 };
            const selection = editing && 'id' in editing && editing.id === category.id ? editing.action : null;
            const ArchiveIcon = total ? ArrowRightLeft : Archive;
            return (
              <li key={category.id} className={`space-y-3 rounded-xl border bg-[#0d1527] p-3 ${selection ? 'border-violet-400/45' : 'border-white/8'}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-[1_1_12rem] space-y-1">
                    <p className="break-words text-sm font-semibold text-slate-100">{category.name}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {total === 0 ? (
                        <span className="text-slate-400">Sin productos</span>
                      ) : total === available ? (
                        <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-emerald-200">
                          {total === 1 ? '1 producto disponible' : `${total} productos disponibles`}
                        </span>
                      ) : (
                        <>
                          <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-slate-300">
                            {total === 1 ? '1 producto' : `${total} productos`}
                          </span>
                          <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-emerald-200">
                            {available === 1 ? '1 disponible' : `${available} disponibles`}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {!selection && <div className="flex flex-wrap gap-1.5">
                    {category.isArchived ? (
                      <button type="button" aria-label={`Restaurar ${category.name}`} disabled={editing !== null}
                        className={`${button} bg-violet-500/15 text-violet-200 hover:bg-violet-500/25`}
                        onClick={() => startEditing({ action: 'restore', id: category.id })}>
                        <RotateCcw aria-hidden="true" className="h-4 w-4" /> Restaurar
                      </button>
                    ) : (
                      <>
                        <button type="button" aria-label={`Editar ${category.name}`} disabled={editing !== null}
                          className={`${button} bg-white/5 text-slate-200 hover:bg-white/10`}
                          onClick={() => startEditing({ action: 'edit', id: category.id })}>
                          <Pencil aria-hidden="true" className="h-4 w-4" /> Editar
                        </button>
                        <button type="button" aria-label={`Archivar ${category.name}`} disabled={editing !== null}
                          className={`${button} bg-amber-500/10 text-amber-200 hover:bg-amber-500/20`}
                          onClick={() => startEditing({ action: 'archive', id: category.id })}>
                          <ArchiveIcon aria-hidden="true" className="h-4 w-4" /> {total ? 'Mover y archivar' : 'Archivar'}
                        </button>
                      </>
                    )}
                    {category.canDelete && total === 0 && (
                      <button type="button" aria-label={`Eliminar ${category.name}`} disabled={editing !== null}
                        className={`${button} bg-rose-500/10 text-rose-200 hover:bg-rose-500/20`}
                        onClick={() => startEditing({ action: 'remove', id: category.id })}>
                        <Trash2 aria-hidden="true" className="h-4 w-4" /> Eliminar
                      </button>
                    )}
                  </div>}
                </div>
                {selection === 'edit' && (
                  <FormularioCategoria category={category} onCancel={() => setEditing(null)} onSaved={saved} />
                )}
                {selection && selection !== 'edit' && (
                  <ConfirmarAccionCategoria action={selection} category={category} count={total}
                    destinations={active.filter(({ id }) => id !== category.id)}
                    onCancel={() => setEditing(null)}
                    onDone={(change) => {
                      if (change.action === 'archive') {
                        completed(change, `«${category.name}» se archivó.${change.destination ? ` Productos movidos a «${change.destination.name}».` : ''}`);
                      } else {
                        completed(change, selection === 'restore'
                          ? `«${category.name}» se restauró.`
                          : `«${category.name}» se eliminó.`);
                      }
                    }} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
