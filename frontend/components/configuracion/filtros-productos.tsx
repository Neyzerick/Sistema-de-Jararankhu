import { useId, useState } from 'react';
import { Archive, ArrowDownUp, CircleMinus, Layers, Plus, Power, RotateCcw, Search, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { SECCION_MENU } from '@/components/etiqueta-seccion-menu';
import { agruparPorOrdenDelMenu, DESTINATIONS, MENU_SECTIONS, menuSections, productsBySection, type CategoriaMenu, type Destination, type MenuSection } from '@/lib/catalogo';
import type { CatalogProduct } from './editor-producto';
import { DESTINATION_STYLE } from './estilo-secciones';
import { OpcionesFiltro } from './opciones-filtro';

type EstadoProducto = 'todos' | 'activo' | 'inactivo' | 'archivado';
type OrdenProducto = 'nombre-asc' | 'nombre-desc' | 'precio-asc' | 'precio-desc' | 'menu';

const secciones = menuSections.map((section) => ({ value: section, label: MENU_SECTIONS[section].label, ...SECCION_MENU[section] }));
const tipos = [
  { value: '' as const, label: 'Todos' },
  ...secciones,
];
const destinos = [
  { value: '' as const, label: 'Todos' },
  ...Object.entries(DESTINATIONS).map(([id, label]) => ({
    value: id as Destination, label, ...DESTINATION_STYLE[id as Destination],
  })),
];
const estados = [
  { value: 'todos', label: 'Todos', Icon: Layers },
  { value: 'activo', label: 'Activos', Icon: Power, tone: 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200' },
  { value: 'inactivo', label: 'Inactivos', Icon: CircleMinus, tone: 'border-rose-400/45 bg-rose-500/15 text-rose-300' },
  { value: 'archivado', label: 'Archivados', Icon: Archive, tone: 'border-amber-400/45 bg-amber-500/20 text-amber-200' },
] satisfies { value: EstadoProducto; label: string; Icon: typeof Archive; tone?: string }[];

const porNombre = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

export const filtrosIniciales = {
  search: '',
  category: '',
  section: '' as MenuSection | '',
  destination: '' as Destination | '',
  status: 'todos' as EstadoProducto,
  minPrice: '',
  maxPrice: '',
  order: 'nombre-asc' as OrdenProducto,
};

export type FiltrosCatalogo = typeof filtrosIniciales;

function seccionDelFiltro({ section, order }: FiltrosCatalogo): MenuSection | '' {
  return section || (order === 'menu' ? 'CORTESIA' : '');
}

function rangoPrecio({ minPrice, maxPrice }: FiltrosCatalogo) {
  const min = minPrice === '' ? 0 : Number(minPrice);
  const max = maxPrice === '' ? Infinity : Number(maxPrice);
  return { min, max, valid: min >= 0 && min <= max };
}

export function filtrarProductos(products: CatalogProduct[], filters: FiltrosCatalogo) {
  const term = filters.search.trim().toLocaleLowerCase('es');
  const { min, max, valid } = rangoPrecio(filters);
  if (!valid) return [];
  const filtraPrecio = filters.minPrice !== '' || filters.maxPrice !== '';
  const section = seccionDelFiltro(filters);

  return products.filter((product) => {
    const status = product.isArchived ? 'archivado' : product.isAvailable ? 'activo' : 'inactivo';
    if (filters.status !== 'todos' && filters.status !== status) return false;
    if (filters.category && product.category !== filters.category) return false;
    if (section && !product[MENU_SECTIONS[section].flag]) return false;
    if (filters.destination && product.destination !== filters.destination) return false;
    if (filtraPrecio && (product.price == null || Number(product.price) < min || Number(product.price) > max)) return false;
    return !term || [product.name, product.description, product.menuCategory.name]
      .some((value) => value?.toLocaleLowerCase('es').includes(term));
  });
}

export function ordenarProductos(products: CatalogProduct[], filters: FiltrosCatalogo) {
  const { order } = filters;
  const section = seccionDelFiltro(filters);
  if (order === 'menu' && section) {
    const sectionProducts = productsBySection(products, section);
    const groups = agruparPorOrdenDelMenu(sectionProducts);
    return [...groups.flatMap(({ items }) => items), ...products.filter((item) => !item[MENU_SECTIONS[section].flag])];
  }

  return [...products].sort((first, second) => {
    const name = porNombre.compare(first.name, second.name);
    if (order === 'nombre-asc' || order === 'nombre-desc') {
      return (order === 'nombre-asc' ? name : -name) || first.id - second.id;
    }
    const missingPrice = Number(first.price == null) - Number(second.price == null);
    const price = Number(first.price ?? 0) - Number(second.price ?? 0);
    return missingPrice || (order === 'precio-asc' ? price : -price) || name || first.id - second.id;
  });
}

const control = 'min-h-10 min-w-0 w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2';
const field = 'min-w-0 space-y-1';

export function FiltrosProductos({ filters, categories, count, creating, onChange, onCreate }: {
  filters: FiltrosCatalogo;
  categories: CategoriaMenu[];
  count: number;
  creating: boolean;
  onChange: (filters: FiltrosCatalogo) => void;
  onCreate: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const filtersId = useId();
  const priceErrorId = useId();
  const hasFilters = Object.keys(filtrosIniciales).some((key) => {
    const field = key as keyof FiltrosCatalogo;
    return filters[field] !== filtrosIniciales[field];
  });
  const validRange = rangoPrecio(filters).valid;

  function update<Key extends keyof FiltrosCatalogo>(key: Key, value: FiltrosCatalogo[Key]) {
    onChange({ ...filters, [key]: value });
  }

  return (
    <div className="@container space-y-3 rounded-2xl border border-white/8 bg-[#111a2e]/90 p-3 text-xs text-slate-200 shadow-lg sm:p-4">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 @lg:grid-cols-[minmax(0,1fr)_auto_auto] @2xl:grid-cols-[minmax(0,1fr)_auto]">
        <label className="col-span-2 flex min-h-10 min-w-0 items-center gap-2 rounded-xl bg-[#09101c] px-3 py-2 focus-within:bg-[#17233b] @lg:col-span-1">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
          <input type="search" aria-label="Buscar productos" placeholder="Buscar producto"
            className="w-full min-w-0 bg-transparent! text-sm shadow-none! focus:outline-hidden"
            value={filters.search} onChange={(event) => update('search', event.target.value)} />
        </label>
        <button type="button" aria-expanded={expanded} aria-controls={filtersId} onClick={() => setExpanded(!expanded)}
          className="flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-3 py-2 font-bold hover:bg-white/5 @2xl:hidden">
          <SlidersHorizontal aria-hidden="true" className="h-4 w-4" /> Filtros
        </button>
        <button type="button" disabled={creating} onClick={onCreate}
          className="flex min-h-10 min-w-0 items-center justify-center gap-2 justify-self-end rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-3 py-2 font-black text-white shadow-lg shadow-[#7c5cff]/20 hover:brightness-110 disabled:opacity-40">
          <Plus aria-hidden="true" className="h-4 w-4 shrink-0" /> Nuevo producto
        </button>
      </div>
      <div id={filtersId} className={`${expanded ? 'grid' : 'hidden'} min-w-0 grid-cols-1 items-start gap-3 @lg:grid-cols-2 @2xl:grid @5xl:grid-cols-12`}>
        <label className={`block ${field} @5xl:col-span-4`}>
          <span className="font-semibold text-slate-400">Categoría</span>
          <select aria-label="Filtrar por categoría" value={filters.category}
            onChange={(event) => update('category', event.target.value)} className={control}>
            <option value="">Todas las categorías</option>
            {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <div className={`${field} @5xl:col-span-4`}>
          <p className="font-semibold text-slate-400">Tipo</p>
          <OpcionesFiltro expandir label="Filtrar por tipo" value={seccionDelFiltro(filters)}
            options={filters.order === 'menu' ? secciones : tipos}
            onChange={(value) => update('section', value)} />
        </div>
        <div className={`${field} @5xl:col-span-4`}>
          <p className="font-semibold text-slate-400">Destino</p>
          <OpcionesFiltro expandir label="Filtrar por destino" value={filters.destination} options={destinos}
            onChange={(value) => update('destination', value)} />
        </div>
        <div className={`${field} @5xl:col-span-5`}>
          <p className="font-semibold text-slate-400">Estado</p>
          <OpcionesFiltro expandir label="Filtrar por estado" value={filters.status} options={estados}
            onChange={(value) => update('status', value)} />
        </div>
        <fieldset className="grid min-w-0 grid-cols-2 gap-2 @5xl:col-span-4">
          <legend className="mb-1 font-semibold text-slate-400">Precio configurado (Bs)</legend>
          <input aria-label="Precio mínimo (Bs)" type="number" min="0" step="0.01" placeholder="Mínimo"
            aria-invalid={!validRange} aria-describedby={!validRange ? priceErrorId : undefined}
            value={filters.minPrice} onChange={(event) => update('minPrice', event.target.value)} className={control} />
          <input aria-label="Precio máximo (Bs)" type="number" min="0" step="0.01" placeholder="Máximo"
            aria-invalid={!validRange} aria-describedby={!validRange ? priceErrorId : undefined}
            value={filters.maxPrice} onChange={(event) => update('maxPrice', event.target.value)} className={control} />
        </fieldset>
        <label className={`block ${field} @5xl:col-span-3`}>
          <span className="flex items-center gap-1.5 font-semibold text-slate-400">
            <ArrowDownUp aria-hidden="true" className="h-3.5 w-3.5" /> Ordenar por
          </span>
          <select value={filters.order} onChange={(event) => update('order', event.target.value as OrdenProducto)}
            className={control}>
            <option value="nombre-asc">Nombre A–Z</option>
            <option value="nombre-desc">Nombre Z–A</option>
            <option value="precio-asc">Precio de menor a mayor</option>
            <option value="precio-desc">Precio de mayor a menor</option>
            <option value="menu">Orden del menú</option>
          </select>
        </label>
        {!validRange && <p id={priceErrorId} role="alert" className="col-span-full text-rose-300">Ingresa precios positivos o cero. El máximo debe ser igual o mayor al mínimo.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
        <p role="status" className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#09101c] px-2.5 text-xs font-semibold text-slate-200">
          <ShoppingBag aria-hidden="true" className="size-4 shrink-0 text-violet-300" />
          <span><strong className="text-sm font-bold tabular-nums text-white">{count}</strong>{' '}
            {count === 1 ? 'producto' : 'productos'}
          </span>
        </p>
        <button type="button" disabled={!hasFilters} onClick={() => onChange(filtrosIniciales)}
          className="ml-auto inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-3 py-1.5 font-semibold text-violet-100 transition-colors enabled:hover:border-violet-300/65 enabled:hover:bg-violet-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:border-white/10 disabled:bg-white/5 disabled:text-slate-400">
          <RotateCcw aria-hidden="true" className="size-3.5 shrink-0" />
          Limpiar filtros
        </button>
      </div>
    </div>
  );
}
