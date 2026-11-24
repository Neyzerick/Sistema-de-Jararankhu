import { useState, type FormEvent } from 'react';
import { Archive, ArrowRightLeft, Pencil, Plus, RotateCcw, Search, Tags, Trash2 } from 'lucide-react';
import { consultarApi } from '@/lib/cliente-api';
import type { CategoriaMenu } from '@/lib/catalogo';
import { obtenerMensajeError } from '@/lib/errores';
import { categoriasUrl, ConfirmarAccionCategoria, type AccionCategoria, type CambioCategoria } from './accion-categoria';
import { OpcionesFiltro } from './opciones-filtro';

function FormularioCategoria({ categoria, alCancelar, alGuardarCambios }: {
  categoria?: CategoriaMenu;
  alCancelar: () => void;
  alGuardarCambios: (categoria: CategoriaMenu) => void;
}) {
  const [nombre, establecerNombre] = useState(categoria?.name ?? '');
  const [ocupado, establecerOcupado] = useState(false);
  const [error, establecerError] = useState('');
  const depurado = nombre.normalize('NFC').trim().replace(/\s+/gu, ' ');

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado || !depurado || depurado === categoria?.name) return;
    establecerOcupado(true);
    establecerError('');
    try {
      const url = categoria ? `${categoriasUrl}/${encodeURIComponent(categoria.id)}` : categoriasUrl;
      const guardado = await consultarApi<CategoriaMenu>(url, {
        method: categoria ? 'PATCH' : 'POST',
        body: JSON.stringify({ name: depurado }),
      });
      alGuardarCambios(guardado);
    } catch (error) {
      establecerError(obtenerMensajeError(error, 'No se pudo guardar la categoría'));
    } finally {
      establecerOcupado(false);
    }
  }

  return (
    <form aria-label={categoria ? `Editar ${categoria.name}` : 'Nueva categoría'}
      className="space-y-2 rounded-xl border border-violet-400/45 bg-violet-500/10 p-3" onSubmit={guardar}>
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-slate-300">Nombre de la categoría</span>
        <input required maxLength={80} value={nombre} disabled={ocupado}
          onChange={(evento) => { establecerNombre(evento.target.value); establecerError(''); }}
          className="w-full rounded-lg border bg-[#09101c] px-3 py-2 text-sm text-white" />
      </label>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={ocupado} onClick={alCancelar}
          className="rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-50">Cancelar</button>
        <button type="submit" disabled={ocupado || !depurado || depurado === categoria?.name}
          className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40">
          {ocupado ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}

const vistas = [
  { valor: 'active', etiqueta: 'Activas', IconoComponente: Tags },
  { valor: 'archived', etiqueta: 'Archivadas', IconoComponente: Archive },
] as const;

export function PanelCategorias({ categorias, cantidadesPorProducto, alCambiar }: {
  categorias: CategoriaMenu[];
  cantidadesPorProducto: ReadonlyMap<string, { total: number; available: number }>;
  alCambiar: (cambiar: CambioCategoria) => void;
}) {
  const [editando, establecerEditando] = useState<{ action: 'new' } | { action: 'edit' | AccionCategoria; id: string } | null>(null);
  const [vista, establecerVista] = useState<'active' | 'archived'>('active');
  const [busqueda, establecerBusqueda] = useState('');
  const [aviso, establecerAviso] = useState('');
  const termino = busqueda.trim().toLocaleLowerCase('es');
  const visible = categorias.filter((categoria) =>
    categoria.isArchived === (vista === 'archived') && categoria.name.toLocaleLowerCase('es').includes(termino));
  const activo = categorias.filter((categoria) => !categoria.isArchived);
  const boton = 'inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors disabled:opacity-40';

  function comenzarEdicion(seleccion: NonNullable<typeof editando>) {
    establecerAviso('');
    establecerEditando(seleccion);
  }

  function completado(cambiar: CambioCategoria, mensaje: string) {
    alCambiar(cambiar);
    establecerEditando(null);
    establecerAviso(mensaje);
  }

  function guardado(categoria: CategoriaMenu) {
    completado({ action: 'save', category: categoria }, `«${categoria.name}» se guardó correctamente.`);
  }

  return (
    <section aria-label="Categorías del menú" className="space-y-3 rounded-2xl border border-white/8 bg-[#111a2e]/90 p-3 sm:p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <Tags aria-hidden="true" className="h-4 w-4 text-violet-300" /> Categorías del menú
        </h3>
        <button type="button" disabled={editando !== null} onClick={() => { establecerVista('active'); establecerBusqueda(''); comenzarEdicion({ action: 'new' }); }}
          className="flex items-center gap-2 rounded-xl bg-violet-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40">
          <Plus aria-hidden="true" className="h-4 w-4" /> Nueva categoría
        </button>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <OpcionesFiltro etiqueta="Estado de la categoría" valor={vista} opciones={[...vistas]}
          alCambiar={(siguiente) => {
            if (siguiente === vista) return;
            establecerEditando(null);
            establecerAviso('');
            establecerVista(siguiente);
          }} />
        <label className="flex min-w-0 flex-[1_1_13rem] items-center gap-2 rounded-xl bg-[#09101c] px-3 py-2 text-sm focus-within:bg-[#17233b]">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
          <input type="search" aria-label="Buscar categorías" placeholder="Buscar categoría"
            className="min-w-0 w-full bg-transparent! text-slate-100 shadow-none! focus:outline-hidden"
            value={busqueda} disabled={editando !== null} onChange={(evento) => establecerBusqueda(evento.target.value)} />
        </label>
      </div>
      {aviso && <p role="status" className="text-xs text-emerald-300">{aviso}</p>}
      {editando?.action === 'new' && <FormularioCategoria alCancelar={() => establecerEditando(null)} alGuardarCambios={guardado} />}
      {visible.length === 0 ? <p className="py-4 text-center text-sm text-slate-400">
        {termino ? 'No hay categorías para esa búsqueda.' : vista === 'archived' ? 'Aún no hay categorías archivadas.' : 'Aún no hay categorías activas.'}
      </p> : (
        <ul className="grid gap-2">
          {visible.map((categoria) => {
            const { total, available: disponible } = cantidadesPorProducto.get(categoria.id) ?? { total: 0, available: 0 };
            const seleccion = editando && 'id' in editando && editando.id === categoria.id ? editando.action : null;
            const IconoArchivo = total ? ArrowRightLeft : Archive;
            return (
              <li key={categoria.id} className={`space-y-3 rounded-xl border bg-[#0d1527] p-3 ${seleccion ? 'border-violet-400/45' : 'border-white/8'}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-[1_1_12rem] space-y-1">
                    <p className="break-words text-sm font-semibold text-slate-100">{categoria.name}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {total === 0 ? (
                        <span className="text-slate-400">Sin productos</span>
                      ) : total === disponible ? (
                        <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-emerald-200">
                          {total === 1 ? '1 producto disponible' : `${total} productos disponibles`}
                        </span>
                      ) : (
                        <>
                          <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-slate-300">
                            {total === 1 ? '1 producto' : `${total} productos`}
                          </span>
                          <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-emerald-200">
                            {disponible === 1 ? '1 disponible' : `${disponible} disponibles`}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {!seleccion && <div className="flex flex-wrap gap-1.5">
                    {categoria.isArchived ? (
                      <button type="button" aria-label={`Restaurar ${categoria.name}`} disabled={editando !== null}
                        className={`${boton} bg-violet-500/15 text-violet-200 hover:bg-violet-500/25`}
                        onClick={() => comenzarEdicion({ action: 'restore', id: categoria.id })}>
                        <RotateCcw aria-hidden="true" className="h-4 w-4" /> Restaurar
                      </button>
                    ) : (
                      <>
                        <button type="button" aria-label={`Editar ${categoria.name}`} disabled={editando !== null}
                          className={`${boton} bg-white/5 text-slate-200 hover:bg-white/10`}
                          onClick={() => comenzarEdicion({ action: 'edit', id: categoria.id })}>
                          <Pencil aria-hidden="true" className="h-4 w-4" /> Editar
                        </button>
                        <button type="button" aria-label={`Archivar ${categoria.name}`} disabled={editando !== null}
                          className={`${boton} bg-amber-500/10 text-amber-200 hover:bg-amber-500/20`}
                          onClick={() => comenzarEdicion({ action: 'archive', id: categoria.id })}>
                          <IconoArchivo aria-hidden="true" className="h-4 w-4" /> {total ? 'Mover y archivar' : 'Archivar'}
                        </button>
                      </>
                    )}
                    {categoria.canDelete && total === 0 && (
                      <button type="button" aria-label={`Eliminar ${categoria.name}`} disabled={editando !== null}
                        className={`${boton} bg-rose-500/10 text-rose-200 hover:bg-rose-500/20`}
                        onClick={() => comenzarEdicion({ action: 'remove', id: categoria.id })}>
                        <Trash2 aria-hidden="true" className="h-4 w-4" /> Eliminar
                      </button>
                    )}
                  </div>}
                </div>
                {seleccion === 'edit' && (
                  <FormularioCategoria categoria={categoria} alCancelar={() => establecerEditando(null)} alGuardarCambios={guardado} />
                )}
                {seleccion && seleccion !== 'edit' && (
                  <ConfirmarAccionCategoria accion={seleccion} categoria={categoria} cantidad={total}
                    destinos={activo.filter(({ id }) => id !== categoria.id)}
                    alCancelar={() => establecerEditando(null)}
                    alFinalizar={(cambiar) => {
                      if (cambiar.action === 'archive') {
                        completado(cambiar, `«${categoria.name}» se archivó.${cambiar.destination ? ` Productos movidos a «${cambiar.destination.name}».` : ''}`);
                      } else {
                        completado(cambiar, seleccion === 'restore'
                          ? `«${categoria.name}» se restauró.`
                          : `«${categoria.name}» se eliminó.`);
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
