import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ListOrdered, ShoppingBag, Tags } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { MENU_SECTIONS, type CategoriaMenu, type MenuSection } from '@/lib/catalogo';
import { getErrorMessage } from '@/lib/errors';
import { OrdenMenu, type PanelOrdenMenu } from './orden-menu';
import { PestanasMenu, type PantallaMenu } from '@/components/pedidos/menu-productos';
import { NuevoProducto, type CatalogProduct, type GuardarProducto } from './editor-producto';
import { FilaProducto } from './fila-producto';
import { TarjetaProducto } from './tarjeta-producto';
import { filtrarProductos, filtrosIniciales, FiltrosProductos, ordenarProductos } from './filtros-productos';
import { categoriasUrl, type CambioCategoria } from './accion-categoria';
import { PanelCategorias } from './panel-categorias';

const catalogUrl = '/settings/catalog';
const desktopTableQuery = '(min-width: 48rem)';

function productBody(changes: Parameters<GuardarProducto>[0], image?: File) {
  const data = JSON.stringify(changes);
  if (!image) return data;
  const body = new FormData();
  body.set('product', data);
  body.set('image', image);
  return body;
}

function subscribeDesktopTable(listener: () => void) {
  const media = window.matchMedia(desktopTableQuery);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

function isDesktopTable() {
  return window.matchMedia(desktopTableQuery).matches;
}

const tabs = [
  { id: 'productos', label: 'Productos', Icon: ShoppingBag },
  { id: 'categorias', label: 'Categorías', Icon: Tags },
  { id: 'orden', label: 'Orden del menú', Icon: ListOrdered },
] as const;

function Productos({ products, categories, onUpdate, onRemove }: {
  products: CatalogProduct[];
  categories: CategoriaMenu[];
  onUpdate: (product: CatalogProduct) => void;
  onRemove: (id: number) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [filters, setFilters] = useState(filtrosIniciales);
  const desktop = useSyncExternalStore(subscribeDesktopTable, isDesktopTable, () => false);
  const visible = new Set(filtrarProductos(products, filters).map(({ id }) => id));

  async function archive(product: CatalogProduct) {
    const action = product.isArchived ? 'unarchive' : 'archive';
    if (!window.confirm(product.isArchived ? `¿Desarchivar «${product.name}»?`
      : `¿Archivar «${product.name}»? Se conservará su historial de pedidos.`)) return;
    const updated = await apiFetch<Pick<CatalogProduct, 'isAvailable' | 'isArchived'>>(`${catalogUrl}/${product.id}/${action}`, { method: 'PATCH' });
    onUpdate({ ...product, isArchived: updated.isArchived, isAvailable: updated.isAvailable });
  }

  async function remove(product: CatalogProduct) {
    if (!window.confirm(`¿Eliminar «${product.name}» del catálogo?`)) return;
    await apiFetch(`${catalogUrl}/${product.id}`, { method: 'DELETE' });
    onRemove(product.id);
  }

  const Product = desktop ? FilaProducto : TarjetaProducto;
  const catalog = ordenarProductos(products, filters).map((product) => (
    <Product key={product.id} product={product} categories={categories} hidden={!visible.has(product.id)}
      onSave={async (changes, image) => {
        const updated = await apiFetch<CatalogProduct>(`${catalogUrl}/${product.id}`, {
          method: 'PATCH', body: productBody(changes, image),
        });
        onUpdate(updated);
      }} onArchive={() => archive(product)} onRemove={() => remove(product)} />
  ));

  return (
    <section className="space-y-3" aria-label="Productos">
      <FiltrosProductos filters={filters} categories={categories} count={visible.size} creating={creating}
        onChange={setFilters} onCreate={() => setCreating(true)} />
      {creating && (
        <NuevoProducto categories={categories} onClose={() => setCreating(false)} onSave={async (changes, image) => {
          const product = await apiFetch<CatalogProduct>(catalogUrl, { method: 'POST', body: productBody(changes, image) });
          onUpdate(product);
          setCreating(false);
        }} />
      )}
      {desktop ? (
        <div className="overflow-x-auto rounded-2xl border border-white/8 bg-[#111a2e]/90 shadow-xl">
          <table aria-label="Catálogo de productos" className="w-full text-center text-xs text-slate-300">
            <thead className="border-b border-white/8 bg-[#09101c]/80 text-[10px] font-black uppercase tracking-wider text-slate-400 sm:text-[11px]">
              <tr>
                <th scope="col" className="px-2.5 py-3.5 sm:px-4">Producto</th>
                <th scope="col" className="px-2.5 py-3.5 sm:px-4">Tipo</th>
                <th scope="col" className="px-4 py-3.5">Destino</th>
                <th scope="col" className="px-4 py-3.5">Categoría</th>
                <th scope="col" className="px-4 py-3.5">Precio</th>
                <th scope="col" className="px-2.5 py-3.5 sm:px-4">Acciones</th>
              </tr>
            </thead>
            <tbody>{catalog}</tbody>
          </table>
          {visible.size === 0 && <p className="p-10 text-center text-xs text-slate-400">No hay productos para esos filtros.</p>}
        </div>
      ) : (
        <div className="space-y-2">
          {catalog}
          {visible.size === 0 && <p className="p-6 text-center text-xs text-slate-400">No hay productos para esos filtros.</p>}
        </div>
      )}
    </section>
  );
}

export function PanelCatalogoAdmin() {
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>('productos');
  const [section, setSection] = useState<MenuSection>('CORTESIA');
  const [orderPanel, setOrderPanel] = useState<PanelOrdenMenu>('orden');
  const [previewScreen, setPreviewScreen] = useState<PantallaMenu>('movil');
  const [products, setProducts] = useState<CatalogProduct[] | null>(null);
  const [categories, setCategories] = useState<CategoriaMenu[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    const [nextProducts, nextCategories] = await Promise.all([
      apiFetch<CatalogProduct[]>(`${catalogUrl}?includeArchived=true`, { signal }),
      apiFetch<CategoriaMenu[]>(categoriasUrl, { signal }),
    ]);
    if (signal?.aborted) return;
    setProducts(nextProducts);
    setCategories(nextCategories);
  }, []);

  const sortedCategories = useMemo(() =>
    categories ? [...categories].sort((first, second) => first.name.localeCompare(second.name, 'es')) : null,
  [categories]);
  const activeCategories = useMemo(() => sortedCategories?.filter((category) => !category.isArchived) ?? [], [sortedCategories]);
  const catalog = useMemo(() => {
    if (!products || !categories) return null;
    const names = new Map(categories.map(({ id, name }) => [id, name]));
    const counts = new Map<string, { total: number; available: number }>();
    const items = products.map((product) => {
      const count = counts.get(product.category) ?? { total: 0, available: 0 };
      count.total += 1;
      if (product.isAvailable && !product.isArchived) count.available += 1;
      counts.set(product.category, count);
      const name = names.get(product.category);
      return name === undefined ? product : { ...product, menuCategory: { name } };
    });
    return { items, counts };
  }, [products, categories]);

  function report(error: unknown) {
    setError(getErrorMessage(error, 'No se pudo cargar el catálogo'));
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch((error) => {
      if (!controller.signal.aborted) report(error);
    });
    return () => controller.abort();
  }, [load]);

  function update(product: CatalogProduct) {
    setProducts((previous) => {
      if (!previous) return [product];
      if (!previous.some((item) => item.id === product.id)) return [product, ...previous];
      return previous.map((item) => item.id === product.id ? product : item);
    });
    setCategories((previous) => previous?.map((category) =>
      category.id === product.category && category.canDelete ? { ...category, canDelete: false } : category) ?? null);
  }

  function changeCategory(change: CambioCategoria) {
    if (change.action === 'remove') {
      setCategories((previous) => previous?.filter((item) => item.id !== change.id) ?? null);
      return;
    }

    const destination = change.action === 'archive' ? change.destination : null;
    setCategories((previous) => [
      ...(previous ?? []).filter((item) => item.id !== change.category.id && item.id !== destination?.id),
      change.category,
      ...(destination ? [destination] : []),
    ]);
    if (destination && change.action === 'archive') {
      const moved = new Set(change.movedProductIds);
      setProducts((previous) => previous?.map((product) => moved.has(product.id)
        ? { ...product, category: destination.id, menuCategory: { name: destination.name } }
        : product) ?? null);
    }
  }

  function saveOrder(section: MenuSection, ids: number[]) {
    const positions = new Map(ids.map((id, index) => [id, index + 1]));
    const order = MENU_SECTIONS[section].order;
    setProducts((previous) => previous?.map((item) => {
      const position = positions.get(item.id);
      return position === undefined ? item : { ...item, [order]: position };
    }) ?? null);
  }

  return (
    <div className="space-y-4">
      <nav aria-label="Catálogo" className="flex flex-wrap gap-2">
        {tabs.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${tab === id ? 'border-violet-400/50 bg-violet-500/20 text-violet-100' : 'border-white/10 text-slate-300 hover:bg-white/5'}`}>
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </nav>
      {!catalog && (error ? (
        <div role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
          <button type="button" className="ml-3 underline" onClick={() => { setError(''); void load().catch(report); }}>Reintentar</button>
        </div>
      ) : <p role="status" className="p-4 text-sm text-slate-400">Cargando catálogo…</p>)}
      {catalog && sortedCategories && tab === 'productos' && (
        <Productos products={catalog.items} categories={activeCategories} onUpdate={update}
          onRemove={(id) => setProducts((previous) => previous?.filter((item) => item.id !== id) ?? null)} />
      )}
      {catalog && sortedCategories && tab === 'categorias' && (
        <PanelCategorias categories={sortedCategories} productCounts={catalog.counts} onChange={changeCategory} />
      )}
      {catalog && tab === 'orden' && (
        <>
          <PestanasMenu section={section} onChange={setSection} />
          <OrdenMenu key={section} section={section} products={catalog.items} panel={orderPanel} onPanelChange={setOrderPanel}
            screen={previewScreen} onScreenChange={setPreviewScreen} onSave={saveOrder} onReload={load} />
        </>
      )}
    </div>
  );
}
