import { useState } from 'react';
import { CheckCircle2, ClipboardList, Search } from 'lucide-react';
import { agruparProductosMenu, productosPorSeccion, type SeccionMenu } from '@/lib/catalogo';
import { CuadriculaMenu, PestanasMenu } from './menu-productos';
import { obtenerEtiquetaGrupo, esVentaExterna } from '@/lib/hora-estadia';
import type { EstadoPedidos } from './use-pedidos';
import { estadoYapa } from './estado-yapa';
import { AvisosYapa } from './avisos-yapa';

export function PanelCatalogo({ pedidos }: { pedidos: EstadoPedidos }) {
  const {
    productosMenu, grupoSeleccionado, pedidoActual, idProductoAgregando: idProductoQueSeAgrega, panelMovil, establecerPanelMovil: establecerMovilPanel,
    agregarProducto, maximoCortesias: limiteDeCortesias, cortesiasRestantes: cortesiasPorUsar, horaCalculoYapa: horaYapa,
  } = pedidos;
  const [pestana, establecerPestana] = useState<SeccionMenu>('CORTESIA');
  const [busquedas, establecerBusquedas] = useState<Partial<Record<SeccionMenu, string>>>({});
  const [categorias, establecerCategorias] = useState<Partial<Record<SeccionMenu, string>>>({});
  const ventaExterna = esVentaExterna(grupoSeleccionado);
  const seccion = ventaExterna ? 'ADICIONAL' : pestana;
  const yapa = estadoYapa(grupoSeleccionado, horaYapa);
  const busqueda = busquedas[seccion] ?? '';
  const termino = busqueda.trim().toLocaleLowerCase('es');
  const disponible = productosPorSeccion(productosMenu, seccion);
  const categoriasDisponibles = agruparProductosMenu(disponible);
  const categoriaSeleccionada = categorias[seccion];
  const categoria = categoriasDisponibles.some((grupo) => grupo.categoria === categoriaSeleccionada) ? categoriaSeleccionada : '';
  const visibles = disponible.filter((elemento) => (!categoria || elemento.category === categoria) &&
    (elemento.name.toLocaleLowerCase('es').includes(termino) || elemento.description?.toLocaleLowerCase('es').includes(termino)));

  const cantidades = new Map<number, number>();
  for (const elemento of pedidoActual?.items ?? []) {
    if (seccion === 'YAPA' ? elemento.yapaMemberId : !elemento.yapaMemberId && elemento.isComplimentary === (seccion === 'CORTESIA')) {
      cantidades.set(elemento.menuItemId, (cantidades.get(elemento.menuItemId) ?? 0) + elemento.quantity);
    }
  }

  return (
    <section aria-label="Menú de pedidos"
      className={`${panelMovil === 'menu' ? 'flex' : 'hidden'} min-h-0 w-full flex-col overflow-hidden border-r border-slate-700/40 bg-[#0f172a] lg:flex lg:w-1/2`}>
      <header className="space-y-3 border-b border-slate-700/30 px-4 pb-3 pt-2 sm:px-6">
        <h3 className="flex items-center gap-2 text-base font-black text-white">
          <ClipboardList className="h-4 w-4 text-sky-300" /> Menú
        </h3>
        <PestanasMenu seccion={seccion} alCambiar={establecerPestana} ventaExterna={ventaExterna} />
        <div className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${grupoSeleccionado ? 'border-sky-500/30 bg-sky-500/10 text-slate-200' : 'border-amber-500/25 bg-amber-500/10 text-amber-300'}`}>
          {grupoSeleccionado ? (
            <div>
              <p className="font-bold text-white">
                {ventaExterna ? 'Venta Externa' : 'Grupo'} · {obtenerEtiquetaGrupo(grupoSeleccionado)}
                {!ventaExterna && ` (${grupoSeleccionado.peopleCount} pers.)`}
              </p>
              {seccion === 'CORTESIA' && (cortesiasPorUsar > 0 ? (
                <p className="mt-0.5 text-amber-300">Tienes {cortesiasPorUsar} de {limiteDeCortesias} cortesía(s) por pedir</p>
              ) : (
                <p className="mt-0.5 flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Todas las cortesías pedidas ({limiteDeCortesias}/{limiteDeCortesias})
                </p>
              ))}
              {seccion === 'YAPA' && <div className="mt-1"><AvisosYapa {...yapa} mostrarCompletadas /></div>}
            </div>
          ) : <span>Selecciona un grupo para agregar productos al pedido.</span>}
          <button type="button" onClick={() => establecerMovilPanel('groups')}
            className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white lg:hidden">
            {grupoSeleccionado ? 'Ver Pedido →' : 'Ver Grupos →'}
          </button>
        </div>
        {seccion === 'YAPA' && grupoSeleccionado && !yapa.porPedir &&
          (Number.isFinite(yapa.siguienteInstante) || !yapa.pedidas) && (
          <p role="status" className="text-xs text-slate-400">
            {Number.isFinite(yapa.siguienteInstante)
              ? `Próxima Yapita en ${Math.ceil((yapa.siguienteInstante - horaYapa) / 60000)} min.`
              : 'Por ahora no hay Yapitas por pedir.'}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <label className="flex min-w-32 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input type="search" aria-label="Buscar en el menú" placeholder="Buscar producto…"
              value={busqueda} onChange={(evento) => establecerBusquedas({ ...busquedas, [seccion]: evento.target.value })}
              className="w-full min-w-0 bg-transparent! shadow-none! focus:outline-hidden text-xs text-slate-200" />
          </label>
          <select aria-label="Categoría del menú" value={categoria}
            onChange={(evento) => establecerCategorias({ ...categorias, [seccion]: evento.target.value })}
            className="max-w-full rounded-xl border border-white/10 bg-slate-900 px-2 py-2 text-xs text-slate-200">
            <option value="">Todas las categorías</option>
            {categoriasDisponibles.map(({ categoria: id, etiqueta }) => <option key={id} value={id}>{etiqueta}</option>)}
          </select>
        </div>
      </header>
      <div className="flex-1 overflow-y-auto">
        {grupoSeleccionado?.paymentStatus !== 'PAGADO' && (seccion !== 'YAPA' || yapa.porPedir > 0) && <CuadriculaMenu seccion={seccion} elementos={visibles} pedido={{
          cantidades, idProductoEnCarga: idProductoQueSeAgrega, grupoSeleccionado: Boolean(grupoSeleccionado), cortesiasDisponibles: cortesiasPorUsar, agregarProducto,
          agregarYapa: yapa.porPedir > 0 ? (elemento) => void agregarProducto(elemento, false, true) : undefined,
        }} />}
      </div>
    </section>
  );
}
