import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ListOrdered, ShoppingBag, Tags } from 'lucide-react';
import { consultarApi } from '@/lib/cliente-api';
import { SECCIONES_MENU, type CategoriaMenu, type SeccionMenu } from '@/lib/catalogo';
import { obtenerMensajeError } from '@/lib/errores';
import { OrdenMenu, type PanelOrdenMenu } from './orden-menu';
import { PestanasMenu, type PantallaMenu } from '@/components/pedidos/menu-productos';
import { NuevoProducto, type ProductoCatalogo, type GuardarProducto } from './editor-producto';
import { FilaProducto } from './fila-producto';
import { TarjetaProducto } from './tarjeta-producto';
import { filtrarProductos, filtrosIniciales, FiltrosProductos, ordenarProductos } from './filtros-productos';
import { categoriasUrl, type CambioCategoria } from './accion-categoria';
import { PanelCategorias } from './panel-categorias';

const urlCatalogo = '/settings/catalog';
const consultaTablaEscritorio = '(min-width: 48rem)';

function crearCuerpoProducto(cambios: Parameters<GuardarProducto>[0], imagen?: File) {
  const datos = JSON.stringify(cambios);
  if (!imagen) return datos;
  const cuerpo = new FormData();
  cuerpo.set('product', datos);
  cuerpo.set('image', imagen);
  return cuerpo;
}

function suscribirTablaEscritorio(alCambiar: () => void) {
  const consultaMedios = window.matchMedia(consultaTablaEscritorio);
  consultaMedios.addEventListener('change', alCambiar);
  return () => consultaMedios.removeEventListener('change', alCambiar);
}

function esTablaEscritorio() {
  return window.matchMedia(consultaTablaEscritorio).matches;
}

const pestanas = [
  { id: 'productos', label: 'Productos', Icon: ShoppingBag },
  { id: 'categorias', label: 'Categorías', Icon: Tags },
  { id: 'orden', label: 'Orden del menú', Icon: ListOrdered },
] as const;

function Productos({ productos, categorias, alActualizar, alEliminar }: {
  productos: ProductoCatalogo[];
  categorias: CategoriaMenu[];
  alActualizar: (producto: ProductoCatalogo) => void;
  alEliminar: (id: number) => void;
}) {
  const [creando, establecerCreando] = useState(false);
  const [filtros, establecerFiltros] = useState(filtrosIniciales);
  const escritorio = useSyncExternalStore(suscribirTablaEscritorio, esTablaEscritorio, () => false);
  const visible = new Set(filtrarProductos(productos, filtros).map(({ id }) => id));

  async function archivar(producto: ProductoCatalogo) {
    const accion = producto.isArchived ? 'unarchive' : 'archive';
    if (!window.confirm(producto.isArchived ? `¿Desarchivar «${producto.name}»?`
      : `¿Archivar «${producto.name}»? Se conservará su historial de pedidos.`)) return;
    const actualizado = await consultarApi<Pick<ProductoCatalogo, 'isAvailable' | 'isArchived'>>(`${urlCatalogo}/${producto.id}/${accion}`, { method: 'PATCH' });
    alActualizar({ ...producto, isArchived: actualizado.isArchived, isAvailable: actualizado.isAvailable });
  }

  async function eliminar(producto: ProductoCatalogo) {
    if (!window.confirm(`¿Eliminar «${producto.name}» del catálogo?`)) return;
    await consultarApi(`${urlCatalogo}/${producto.id}`, { method: 'DELETE' });
    alEliminar(producto.id);
  }

  const Producto = escritorio ? FilaProducto : TarjetaProducto;
  const catalogo = ordenarProductos(productos, filtros).map((producto) => (
    <Producto key={producto.id} producto={producto} categorias={categorias} oculto={!visible.has(producto.id)}
      alGuardar={async (cambios, imagen) => {
        const actualizado = await consultarApi<ProductoCatalogo>(`${urlCatalogo}/${producto.id}`, {
          method: 'PATCH', body: crearCuerpoProducto(cambios, imagen),
        });
        alActualizar(actualizado);
      }} alArchivar={() => archivar(producto)} alEliminar={() => eliminar(producto)} />
  ));

  return (
    <section className="space-y-3" aria-label="Productos">
      <FiltrosProductos filtros={filtros} categorias={categorias} cantidad={visible.size} creando={creando}
        alCambiar={establecerFiltros} alCrear={() => establecerCreando(true)} />
      {creando && (
        <NuevoProducto categorias={categorias} alCerrar={() => establecerCreando(false)} alGuardar={async (cambios, imagen) => {
          const producto = await consultarApi<ProductoCatalogo>(urlCatalogo, { method: 'POST', body: crearCuerpoProducto(cambios, imagen) });
          alActualizar(producto);
          establecerCreando(false);
        }} />
      )}
      {escritorio ? (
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
            <tbody>{catalogo}</tbody>
          </table>
          {visible.size === 0 && <p className="p-10 text-center text-xs text-slate-400">No hay productos para esos filtros.</p>}
        </div>
      ) : (
        <div className="space-y-2">
          {catalogo}
          {visible.size === 0 && <p className="p-6 text-center text-xs text-slate-400">No hay productos para esos filtros.</p>}
        </div>
      )}
    </section>
  );
}

export function PanelCatalogoAdmin() {
  const [pestana, establecerPestana] = useState<(typeof pestanas)[number]['id']>('productos');
  const [seccion, establecerSeccion] = useState<SeccionMenu>('CORTESIA');
  const [panelOrden, establecerPedidoPanel] = useState<PanelOrdenMenu>('orden');
  const [pantallaVistaPrevia, establecerPantallaVistaPrevia] = useState<PantallaMenu>('movil');
  const [productos, establecerProductos] = useState<ProductoCatalogo[] | null>(null);
  const [categorias, establecerCategorias] = useState<CategoriaMenu[] | null>(null);
  const [error, establecerError] = useState('');

  const cargar = useCallback(async (senal?: AbortSignal) => {
    const [siguientesProductos, categoriasSiguientes] = await Promise.all([
      consultarApi<ProductoCatalogo[]>(`${urlCatalogo}?includeArchived=true`, { signal: senal }),
      consultarApi<CategoriaMenu[]>(categoriasUrl, { signal: senal }),
    ]);
    if (senal?.aborted) return;
    establecerProductos(siguientesProductos);
    establecerCategorias(categoriasSiguientes);
  }, []);

  const categoriasOrdenadas = useMemo(() =>
    categorias ? [...categorias].sort((primero, segundo) => primero.name.localeCompare(segundo.name, 'es')) : null,
  [categorias]);
  const categoriasActivas = useMemo(() => categoriasOrdenadas?.filter((categoria) => !categoria.isArchived) ?? [], [categoriasOrdenadas]);
  const catalogo = useMemo(() => {
    if (!productos || !categorias) return null;
    const nombres = new Map(categorias.map(({ id, name: nombre }) => [id, nombre]));
    const cantidades = new Map<string, { total: number; available: number }>();
    const elementos = productos.map((producto) => {
      const cantidad = cantidades.get(producto.category) ?? { total: 0, available: 0 };
      cantidad.total += 1;
      if (producto.isAvailable && !producto.isArchived) cantidad.available += 1;
      cantidades.set(producto.category, cantidad);
      const nombre = nombres.get(producto.category);
      return nombre === undefined ? producto : { ...producto, menuCategory: { name: nombre } };
    });
    return { items: elementos, counts: cantidades };
  }, [productos, categorias]);

  function reporte(error: unknown) {
    establecerError(obtenerMensajeError(error, 'No se pudo cargar el catálogo'));
  }

  useEffect(() => {
    const controlador = new AbortController();
    void cargar(controlador.signal).catch((error) => {
      if (!controlador.signal.aborted) reporte(error);
    });
    return () => controlador.abort();
  }, [cargar]);

  function actualizar(producto: ProductoCatalogo) {
    establecerProductos((anterior) => {
      if (!anterior) return [producto];
      if (!anterior.some((elemento) => elemento.id === producto.id)) return [producto, ...anterior];
      return anterior.map((elemento) => elemento.id === producto.id ? producto : elemento);
    });
    establecerCategorias((anterior) => anterior?.map((categoria) =>
      categoria.id === producto.category && categoria.canDelete ? { ...categoria, canDelete: false } : categoria) ?? null);
  }

  function cambiarCategoria(cambiar: CambioCategoria) {
    if (cambiar.action === 'remove') {
      establecerCategorias((anterior) => anterior?.filter((elemento) => elemento.id !== cambiar.id) ?? null);
      return;
    }

    const destino = cambiar.action === 'archive' ? cambiar.destination : null;
    establecerCategorias((anterior) => [
      ...(anterior ?? []).filter((elemento) => elemento.id !== cambiar.category.id && elemento.id !== destino?.id),
      cambiar.category,
      ...(destino ? [destino] : []),
    ]);
    if (destino && cambiar.action === 'archive') {
      const trasladado = new Set(cambiar.movedProductIds);
      establecerProductos((anterior) => anterior?.map((producto) => trasladado.has(producto.id)
        ? { ...producto, category: destino.id, menuCategory: { name: destino.name } }
        : producto) ?? null);
    }
  }

  function guardarPedido(seccion: SeccionMenu, ids: number[]) {
    const posiciones = new Map(ids.map((id, indice) => [id, indice + 1]));
    const pedido = SECCIONES_MENU[seccion].orden;
    establecerProductos((anterior) => anterior?.map((elemento) => {
      const posicion = posiciones.get(elemento.id);
      return posicion === undefined ? elemento : { ...elemento, [pedido]: posicion };
    }) ?? null);
  }

  return (
    <div className="space-y-4">
      <nav aria-label="Catálogo" className="flex flex-wrap gap-2">
        {pestanas.map(({ id, label: etiqueta, Icon: IconoComponente }) => (
          <button key={id} type="button" aria-pressed={pestana === id} onClick={() => establecerPestana(id)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${pestana === id ? 'border-violet-400/50 bg-violet-500/20 text-violet-100' : 'border-white/10 text-slate-300 hover:bg-white/5'}`}>
            <IconoComponente className="h-4 w-4" /> {etiqueta}
          </button>
        ))}
      </nav>
      {!catalogo && (error ? (
        <div role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
          <button type="button" className="ml-3 underline" onClick={() => { establecerError(''); void cargar().catch(reporte); }}>Reintentar</button>
        </div>
      ) : <p role="status" className="p-4 text-sm text-slate-400">Cargando catálogo…</p>)}
      {catalogo && categoriasOrdenadas && pestana === 'productos' && (
        <Productos productos={catalogo.items} categorias={categoriasActivas} alActualizar={actualizar}
          alEliminar={(id) => establecerProductos((anterior) => anterior?.filter((elemento) => elemento.id !== id) ?? null)} />
      )}
      {catalogo && categoriasOrdenadas && pestana === 'categorias' && (
        <PanelCategorias categorias={categoriasOrdenadas} cantidadesPorProducto={catalogo.counts} alCambiar={cambiarCategoria} />
      )}
      {catalogo && pestana === 'orden' && (
        <>
          <PestanasMenu seccion={seccion} alCambiar={establecerSeccion} />
          <OrdenMenu key={seccion} seccion={seccion} productos={catalogo.items} panel={panelOrden} alCambiarPanel={establecerPedidoPanel}
            pantalla={pantallaVistaPrevia} alCambiarPantalla={establecerPantallaVistaPrevia} alGuardar={guardarPedido} alRecargar={cargar} />
        </>
      )}
    </div>
  );
}
