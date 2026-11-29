import { EstadoPedido, ESTADO_PEDIDO } from '@/components/estado-pedido';
import { useSesion } from '@/components/proveedor-sesion';
import { Bell, CheckCircle2, ChevronUp, ClipboardList, Clock3, Coffee, Receipt, ShoppingBag, Sparkles, Users } from 'lucide-react';
import type { GrupoActivo } from './tipos-pedido';
import { obtenerAvanceProducto } from './avance-pedido';
import { obtenerReferenciaVentaExterna, obtenerEtiquetaGrupo, esVentaExterna } from '@/lib/hora-estadia';
import { FilaProductoEnviado } from './fila-producto-enviado';
import { BorradorPedido } from './borrador-pedido';
import type { EstadoPedidos } from './use-pedidos';
import { estadoYapa } from './estado-yapa';
import { AvisosYapa } from './avisos-yapa';
import { agruparYapitas } from './agrupar-yapitas';

export function DetalleGrupo({ pedidos, grupo }: { pedidos: EstadoPedidos; grupo: GrupoActivo }) {
  const {
    alternarGrupo: alternarGrupoVisible,
    entregarUnidadesPreparadas: entregarTodoLoPreparado,
    totalCortesiasSolicitadas: totalCortesiasPedidas,
    maximoCortesias: limiteDeCortesias,
    cortesiasRestantes: cortesiasPorUsar,
  } = pedidos;
  const pendienteDeInicio = grupo.status === 'PENDIENTE';
  const ventaExterna = esVentaExterna(grupo);
  const { tieneRol } = useSesion();
  const puedeEntregar = !ventaExterna || tieneRol('MESERO') || tieneRol('ADMINISTRADOR');
  const referencia = ventaExterna ? obtenerReferenciaVentaExterna(grupo.clientName) : '';
  // Todos los batches enviados (ya con sentAt) del grupo actual
  const comandasYaEnviadas = (grupo.orders || [])
    .filter((o) => o.sentAt)
    .sort((a, b) => a.batchNumber - b.batchNumber);

  // Batches con ítems LISTO (para el botón de entregar)
  const comandasListas = comandasYaEnviadas.filter((pedido) =>
    pedido.items.some((elemento) => obtenerAvanceProducto(elemento).readyToDeliver > 0),
  );
  const tieneElementosListos = comandasListas.length > 0;

  // Batches entregados (colapsables)
  const comandasEntregadas = comandasYaEnviadas.filter((o) => o.status === 'ENTREGADO');
  const comandasActivasVisibles = comandasYaEnviadas.filter((o) => o.status !== 'ENTREGADO');
  const productosEntregados = Array.from(
    comandasEntregadas.flatMap((comanda) => comanda.items)
      .filter((elemento) => elemento.status === 'ENTREGADO')
      .reduce((acc, elemento) => {
        const clave = `${elemento.menuItemId}:${Boolean(elemento.yapaMemberId)}`;
        const nombre = elemento.yapaMemberId ? `${elemento.menuItem.name} · Yapa` : elemento.menuItem.name;
        const actual = acc.get(clave) || { name: nombre, quantity: 0 };
        actual.quantity += elemento.quantity;
        acc.set(clave, actual);
        return acc;
      }, new Map<string, { name: string; quantity: number }>()),
  );

  return (
    <div

      className="w-full rounded-2xl border-2 border-[#086CA2]/80 bg-gradient-to-b from-[#111e38] to-[#0c162c] shadow-2xl overflow-hidden transition"
    >
      {/* Cabecera del grupo desplegado */}
      <div className="p-3.5 border-b border-slate-700/50 flex items-center justify-between gap-2 bg-white/5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {ventaExterna
              ? <ShoppingBag className="h-5 w-5 text-emerald-400 shrink-0" />
              : pendienteDeInicio
                ? <Receipt className="h-5 w-5 text-amber-300 shrink-0" />
                : <Clock3 className="h-5 w-5 text-[#38bdf8] shrink-0" />
            }
            <h3 className="text-2xl font-black text-white tracking-tight">
              {obtenerEtiquetaGrupo(grupo)}
            </h3>
            {ventaExterna ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                <ShoppingBag aria-hidden="true" className="h-3 w-3" /> Venta externa
              </span>
            ) : (
              <span className="text-xs text-slate-300 font-semibold inline-flex items-center gap-1 bg-white/10 px-2.5 py-0.5 rounded-full">
                <Users className="h-3 w-3" /> {grupo.peopleCount} pers.
              </span>
            )}
          </div>
          {referencia && <p className="mt-1 text-xs text-slate-300">Referencia · {referencia}</p>}
        </div>

        <button
          type="button"
          onClick={() => alternarGrupoVisible(grupo)}
          className="flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:text-white transition shrink-0"
          title="Contraer pedido"
        >
          <span>Contraer</span>
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* ── Alerta PEDIDO LISTO ── */}
      {tieneElementosListos && (
        <div className="mx-3.5 mt-3.5 flex items-center justify-between rounded-2xl border border-estado-listo/50 bg-estado-listo/15 p-3 text-xs font-bold text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.2)] animate-pulse">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-estado-listo animate-bounce shrink-0" />
            <div>
              <p className="text-sm font-black text-white">¡PEDIDO LISTO EN COCINA!</p>
              <p className="text-[11px] text-estado-listo">
                {comandasListas.length} pedido(s) preparado(s). Recoge y entrega a la mesa.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Contenido */}
      <div className="p-3.5 space-y-3">
        {/* Badge de cortesías */}
        {!ventaExterna && (cortesiasPorUsar > 0 ? (
          <div className="flex items-center gap-2 bg-amber-500/15 border border-amber-500/30 rounded-xl px-3 py-2">
            <Coffee className="h-4 w-4 text-amber-400 shrink-0" />
            <div>
              <p className="text-xs font-black text-amber-300">
                {cortesiasPorUsar} bebida{cortesiasPorUsar !== 1 ? 's' : ''} de cortesía pendiente{cortesiasPorUsar !== 1 ? 's' : ''} por pedir
              </p>
              <p className="text-[10px] text-amber-500 font-semibold">
                {totalCortesiasPedidas} de {limiteDeCortesias} pedidas
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <p className="text-xs font-black text-emerald-300">
              Todas las cortesías pedidas ({limiteDeCortesias}/{limiteDeCortesias})
            </p>
          </div>
        ))}
        {!ventaExterna && <AvisosYapa {...estadoYapa(grupo, pedidos.horaCalculoYapa)} mostrarCompletadas />}

        {/* ── PEDIDOS ACTIVOS (EN_PREPARACION / LISTO) ── */}
        {comandasActivasVisibles.map((comanda) => {
          const yapitas = agruparYapitas(comanda.items);
          const totalesComanda = comanda.items.reduce(
            (totales, elemento) => {
              const avance = obtenerAvanceProducto(elemento);
              return {
                total: totales.total + avance.total,
                prepared: totales.prepared + avance.prepared,
                delivered: totales.delivered + avance.delivered,
                readyToDeliver: totales.readyToDeliver + avance.readyToDeliver,
              };
            },
            { total: 0, prepared: 0, delivered: 0, readyToDeliver: 0 },
          );
          const unidadesAunEnPreparacion = totalesComanda.total - totalesComanda.prepared;
          const esTotalmenteListo = totalesComanda.prepared === totalesComanda.total && totalesComanda.delivered < totalesComanda.total;
          const parcialmenteListo = totalesComanda.readyToDeliver > 0 && unidadesAunEnPreparacion > 0;
          const estado = comanda.status === 'CANCELADO' ? 'CANCELADO' : esTotalmenteListo ? 'LISTO' : comanda.status;
          const etiqueta = estado === 'LISTO' ? '¡Todo preparado!'
            : estado === 'EN_PREPARACION' ? `${unidadesAunEnPreparacion} en preparación` : undefined;
          return (
            <div
              key={comanda.id}
              className={`rounded-xl border p-3 space-y-2 ${estado === 'CANCELADO'
                ? 'border-estado-cancelado/25 bg-estado-cancelado/5'
                : esTotalmenteListo || parcialmenteListo
                  ? 'border-estado-listo/30 bg-estado-listo/5'
                  : 'border-white/10 bg-white/3'
                }`}
            >
              {/* Header del pedido */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-black text-slate-200">
                    Pedido #{comanda.batchNumber}
                  </span>
                  <EstadoPedido estado={estado} etiqueta={etiqueta} claseCss="rounded-full px-2 py-0.5 text-[10px] font-bold" />
                </div>
                {/* Botón entregar preparados de este pedido */}
                {puedeEntregar && totalesComanda.readyToDeliver > 0 && (
                  <button
                    type="button"
                    onClick={() => entregarTodoLoPreparado(comanda)}
                    className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3 py-1.5 text-[11px] font-black text-white shadow transition hover:brightness-110 active:scale-95"
                    title="Entregar únicamente los ítems preparados a la mesa"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{esTotalmenteListo ? 'Entregar' : `Entregar (${totalesComanda.readyToDeliver})`}</span>
                  </button>
                )}
              </div>

              {/* Ítems del pedido (compactos) */}
              <div className="space-y-1">
                {comanda.items.some((i) => i.isComplimentary && !i.yapaMemberId) && (
                  <div>
                    <p className="text-[9px] font-extrabold uppercase tracking-widest text-menu-cortesia mb-1 flex items-center gap-1">
                      <Coffee className="h-2.5 w-2.5" /> Cortesías
                    </p>
                    {comanda.items.filter((i) => i.isComplimentary && !i.yapaMemberId).map((elemento) => (
                      <FilaProductoEnviado
                        key={elemento.id}
                        elemento={elemento}
                      />
                    ))}
                  </div>
                )}
                {yapitas.size > 0 && (
                  <div>
                    <p className="mb-1 flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-widest text-menu-yapa">
                      <Sparkles aria-hidden="true" className="size-3" /> Yapitas
                    </p>
                    {Array.from(yapitas, ([clave, { unidad, cantidad, preparadas, entregadas }]) => (
                      <FilaProductoEnviado key={clave} elemento={{
                        ...unidad, quantity: cantidad, preparedRegularQuantity: preparadas, deliveredRegularQuantity: entregadas,
                      }} />
                    ))}
                  </div>
                )}
                {comanda.items.filter((i) => !i.isComplimentary).length > 0 && (
                  <div>
                    <p className="text-[9px] font-extrabold uppercase tracking-widest text-menu-adicional mb-1 flex items-center gap-1 mt-1.5">
                      <ClipboardList className="h-2.5 w-2.5" /> Adicionales
                    </p>
                    {comanda.items.filter((i) => !i.isComplimentary).map((elemento) => (
                      <FilaProductoEnviado
                        key={elemento.id}
                        elemento={elemento}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* ── PEDIDOS ENTREGADOS (colapsados) ── */}
        {comandasEntregadas.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer list-none flex items-center gap-2 text-[11px] font-bold text-estado-entregado hover:text-green-200 transition py-1">
              <ESTADO_PEDIDO.ENTREGADO.Icono aria-hidden="true" className="h-3.5 w-3.5" />
              {comandasEntregadas.length} pedido{comandasEntregadas.length !== 1 ? 's' : ''} entregado{comandasEntregadas.length !== 1 ? 's' : ''}
              <span className="ml-auto text-[9px] text-slate-600 group-open:hidden">▼ ver</span>
              <span className="ml-auto text-[9px] text-slate-600 hidden group-open:inline">▲ ocultar</span>
            </summary>
            <div className="mt-1 space-y-1.5 pl-2">
              {productosEntregados.length > 0 && (
                <div className="rounded-lg border border-estado-entregado/25 px-3 py-2 text-[10px]">
                  <p className="mb-1 font-black uppercase tracking-wide text-estado-entregado">Productos entregados</p>
                  {productosEntregados.map(([clave, elemento]) => (
                    <div key={clave} className="flex justify-between text-slate-300"><span>{elemento.name}</span><span className="font-black text-estado-entregado">×{elemento.quantity}</span></div>
                  ))}
                </div>
              )}

            </div>
          </details>
        )}

        {ventaExterna && grupo.paymentStatus === 'PAGADO'
          ? <p className="text-sm font-bold text-emerald-300">Venta cobrada · Pendiente de entrega</p>
          : <BorradorPedido pedidos={pedidos} esVentaExterna={ventaExterna} pendienteDeInicio={pendienteDeInicio} />}
      </div>
    </div>
  );
}
