import { useId, useState } from 'react';
import { Archive, ArrowDownUp, CircleMinus, Layers, Plus, Power, RotateCcw, Search, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { ESTILOS_SECCION_MENU } from '@/components/etiqueta-seccion-menu';
import { agruparPorOrdenDelMenu, DESTINOS, SECCIONES_MENU, seccionesMenu, productosPorSeccion, type CategoriaMenu, type Destino, type SeccionMenu } from '@/lib/catalogo';
import type { ProductoCatalogo } from './editor-producto';
import { ESTILO_DESTINO } from './estilo-secciones';
import { OpcionesFiltro } from './opciones-filtro';

type EstadoProducto = 'todos' | 'activo' | 'inactivo' | 'archivado';
type OrdenProducto = 'nombre-asc' | 'nombre-desc' | 'precio-asc' | 'precio-desc' | 'menu';

const secciones = seccionesMenu.map((seccion) => ({ valor: seccion, etiqueta: SECCIONES_MENU[seccion].etiqueta, IconoComponente: ESTILOS_SECCION_MENU[seccion].Icono, tono: ESTILOS_SECCION_MENU[seccion].tono }));
const tipos = [
  { valor: '' as const, etiqueta: 'Todos' },
  ...secciones,
];
const destinos = [
  { valor: '' as const, etiqueta: 'Todos' },
  ...Object.entries(DESTINOS).map(([id, etiqueta]) => ({
    valor: id as Destino, etiqueta, IconoComponente: ESTILO_DESTINO[id as Destino].Icono, tono: ESTILO_DESTINO[id as Destino].tono,
  })),
];
const estados = [
  { valor: 'todos', etiqueta: 'Todos', IconoComponente: Layers },
  { valor: 'activo', etiqueta: 'Activos', IconoComponente: Power, tono: 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200' },
  { valor: 'inactivo', etiqueta: 'Inactivos', IconoComponente: CircleMinus, tono: 'border-rose-400/45 bg-rose-500/15 text-rose-300' },
  { valor: 'archivado', etiqueta: 'Archivados', IconoComponente: Archive, tono: 'border-amber-400/45 bg-amber-500/20 text-amber-200' },
] satisfies { valor: EstadoProducto; etiqueta: string; IconoComponente: typeof Archive; tono?: string }[];

const porNombre = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

export const filtrosIniciales = {
  busqueda: '',
  categoria: '',
  seccion: '' as SeccionMenu | '',
  destino: '' as Destino | '',
  estado: 'todos' as EstadoProducto,
  precioMinimo: '',
  precioMaximo: '',
  orden: 'nombre-asc' as OrdenProducto,
};

export type FiltrosCatalogo = typeof filtrosIniciales;

function seccionDelFiltro({ seccion, orden: pedido }: FiltrosCatalogo): SeccionMenu | '' {
  return seccion || (pedido === 'menu' ? 'CORTESIA' : '');
}

function rangoPrecio({ precioMinimo, precioMaximo }: FiltrosCatalogo) {
  const minimo = precioMinimo === '' ? 0 : Number(precioMinimo);
  const maximo = precioMaximo === '' ? Infinity : Number(precioMaximo);
  return { min: minimo, max: maximo, valid: minimo >= 0 && minimo <= maximo };
}

export function filtrarProductos(productos: ProductoCatalogo[], filtros: FiltrosCatalogo) {
  const termino = filtros.busqueda.trim().toLocaleLowerCase('es');
  const { min: minimo, max: maximo, valid: valido } = rangoPrecio(filtros);
  if (!valido) return [];
  const filtraPrecio = filtros.precioMinimo !== '' || filtros.precioMaximo !== '';
  const seccion = seccionDelFiltro(filtros);

  return productos.filter((producto) => {
    const estado = producto.isArchived ? 'archivado' : producto.isAvailable ? 'activo' : 'inactivo';
    if (filtros.estado !== 'todos' && filtros.estado !== estado) return false;
    if (filtros.categoria && producto.category !== filtros.categoria) return false;
    if (seccion && !producto[SECCIONES_MENU[seccion].indicador]) return false;
    if (filtros.destino && producto.destination !== filtros.destino) return false;
    if (filtraPrecio && (producto.price == null || Number(producto.price) < minimo || Number(producto.price) > maximo)) return false;
    return !termino || [producto.name, producto.description, producto.menuCategory.name]
      .some((valor) => valor?.toLocaleLowerCase('es').includes(termino));
  });
}

export function ordenarProductos(productos: ProductoCatalogo[], filtros: FiltrosCatalogo) {
  const { orden: pedido } = filtros;
  const seccion = seccionDelFiltro(filtros);
  if (pedido === 'menu' && seccion) {
    const productosDeSeccion = productosPorSeccion(productos, seccion);
    const grupos = agruparPorOrdenDelMenu(productosDeSeccion);
    return [...grupos.flatMap(({ elementos }) => elementos), ...productos.filter((elemento) => !elemento[SECCIONES_MENU[seccion].indicador])];
  }

  return [...productos].sort((primero, segundo) => {
    const nombre = porNombre.compare(primero.name, segundo.name);
    if (pedido === 'nombre-asc' || pedido === 'nombre-desc') {
      return (pedido === 'nombre-asc' ? nombre : -nombre) || primero.id - segundo.id;
    }
    const faltaPrecio = Number(primero.price == null) - Number(segundo.price == null);
    const precio = Number(primero.price ?? 0) - Number(segundo.price ?? 0);
    return faltaPrecio || (pedido === 'precio-asc' ? precio : -precio) || nombre || primero.id - segundo.id;
  });
}

const control = 'min-h-10 min-w-0 w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2';
const campo = 'min-w-0 space-y-1';

export function FiltrosProductos({ filtros, categorias, cantidad, creando, alCambiar, alCrear }: {
  filtros: FiltrosCatalogo;
  categorias: CategoriaMenu[];
  cantidad: number;
  creando: boolean;
  alCambiar: (filtros: FiltrosCatalogo) => void;
  alCrear: () => void;
}) {
  const [expandido, establecerExpandido] = useState(false);
  const idFiltros = useId();
  const idErrorPrecio = useId();
  const tieneFiltros = Object.keys(filtrosIniciales).some((clave) => {
    const campo = clave as keyof FiltrosCatalogo;
    return filtros[campo] !== filtrosIniciales[campo];
  });
  const rangoValido = rangoPrecio(filtros).valid;

  function actualizar<Key extends keyof FiltrosCatalogo>(clave: Key, valor: FiltrosCatalogo[Key]) {
    alCambiar({ ...filtros, [clave]: valor });
  }

  return (
    <div className="@container space-y-3 rounded-2xl border border-white/8 bg-[#111a2e]/90 p-3 text-xs text-slate-200 shadow-lg sm:p-4">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 @lg:grid-cols-[minmax(0,1fr)_auto_auto] @2xl:grid-cols-[minmax(0,1fr)_auto]">
        <label className="col-span-2 flex min-h-10 min-w-0 items-center gap-2 rounded-xl bg-[#09101c] px-3 py-2 focus-within:bg-[#17233b] @lg:col-span-1">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
          <input type="search" aria-label="Buscar productos" placeholder="Buscar producto"
            className="w-full min-w-0 bg-transparent! text-sm shadow-none! focus:outline-hidden"
            value={filtros.busqueda} onChange={(evento) => actualizar('busqueda', evento.target.value)} />
        </label>
        <button type="button" aria-expanded={expandido} aria-controls={idFiltros} onClick={() => establecerExpandido(!expandido)}
          className="flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-3 py-2 font-bold hover:bg-white/5 @2xl:hidden">
          <SlidersHorizontal aria-hidden="true" className="h-4 w-4" /> Filtros
        </button>
        <button type="button" disabled={creando} onClick={alCrear}
          className="flex min-h-10 min-w-0 items-center justify-center gap-2 justify-self-end rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-3 py-2 font-black text-white shadow-lg shadow-[#7c5cff]/20 hover:brightness-110 disabled:opacity-40">
          <Plus aria-hidden="true" className="h-4 w-4 shrink-0" /> Nuevo producto
        </button>
      </div>
      <div id={idFiltros} className={`${expandido ? 'grid' : 'hidden'} min-w-0 grid-cols-1 items-start gap-3 @lg:grid-cols-2 @2xl:grid @5xl:grid-cols-12`}>
        <label className={`block ${campo} @5xl:col-span-4`}>
          <span className="font-semibold text-slate-400">Categoría</span>
          <select aria-label="Filtrar por categoría" value={filtros.categoria}
            onChange={(evento) => actualizar('categoria', evento.target.value)} className={control}>
            <option value="">Todas las categorías</option>
            {categorias.map(({ id, name: nombre }) => <option key={id} value={id}>{nombre}</option>)}
          </select>
        </label>
        <div className={`${campo} @5xl:col-span-4`}>
          <p className="font-semibold text-slate-400">Tipo</p>
          <OpcionesFiltro expandir etiqueta="Filtrar por tipo" valor={seccionDelFiltro(filtros)}
            opciones={filtros.orden === 'menu' ? secciones : tipos}
            alCambiar={(valor) => actualizar('seccion', valor)} />
        </div>
        <div className={`${campo} @5xl:col-span-4`}>
          <p className="font-semibold text-slate-400">Destino</p>
          <OpcionesFiltro expandir etiqueta="Filtrar por destino" valor={filtros.destino} opciones={destinos}
            alCambiar={(valor) => actualizar('destino', valor)} />
        </div>
        <div className={`${campo} @5xl:col-span-5`}>
          <p className="font-semibold text-slate-400">Estado</p>
          <OpcionesFiltro expandir etiqueta="Filtrar por estado" valor={filtros.estado} opciones={estados}
            alCambiar={(valor) => actualizar('estado', valor)} />
        </div>
        <fieldset className="grid min-w-0 grid-cols-2 gap-2 @5xl:col-span-4">
          <legend className="mb-1 font-semibold text-slate-400">Precio configurado (Bs)</legend>
          <input aria-label="Precio mínimo (Bs)" type="number" min="0" step="0.01" placeholder="Mínimo"
            aria-invalid={!rangoValido} aria-describedby={!rangoValido ? idErrorPrecio : undefined}
            value={filtros.precioMinimo} onChange={(evento) => actualizar('precioMinimo', evento.target.value)} className={control} />
          <input aria-label="Precio máximo (Bs)" type="number" min="0" step="0.01" placeholder="Máximo"
            aria-invalid={!rangoValido} aria-describedby={!rangoValido ? idErrorPrecio : undefined}
            value={filtros.precioMaximo} onChange={(evento) => actualizar('precioMaximo', evento.target.value)} className={control} />
        </fieldset>
        <label className={`block ${campo} @5xl:col-span-3`}>
          <span className="flex items-center gap-1.5 font-semibold text-slate-400">
            <ArrowDownUp aria-hidden="true" className="h-3.5 w-3.5" /> Ordenar por
          </span>
          <select value={filtros.orden} onChange={(evento) => actualizar('orden', evento.target.value as OrdenProducto)}
            className={control}>
            <option value="nombre-asc">Nombre A–Z</option>
            <option value="nombre-desc">Nombre Z–A</option>
            <option value="precio-asc">Precio de menor a mayor</option>
            <option value="precio-desc">Precio de mayor a menor</option>
            <option value="menu">Orden del menú</option>
          </select>
        </label>
        {!rangoValido && <p id={idErrorPrecio} role="alert" className="col-span-full text-rose-300">Ingresa precios positivos o cero. El máximo debe ser igual o mayor al mínimo.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
        <p role="status" className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#09101c] px-2.5 text-xs font-semibold text-slate-200">
          <ShoppingBag aria-hidden="true" className="size-4 shrink-0 text-violet-300" />
          <span><strong className="text-sm font-bold tabular-nums text-white">{cantidad}</strong>{' '}
            {cantidad === 1 ? 'producto' : 'productos'}
          </span>
        </p>
        <button type="button" disabled={!tieneFiltros} onClick={() => alCambiar(filtrosIniciales)}
          className="ml-auto inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-3 py-1.5 font-semibold text-violet-100 transition-colors enabled:hover:border-violet-300/65 enabled:hover:bg-violet-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:border-white/10 disabled:bg-white/5 disabled:text-slate-400">
          <RotateCcw aria-hidden="true" className="size-3.5 shrink-0" />
          Limpiar filtros
        </button>
      </div>
    </div>
  );
}
