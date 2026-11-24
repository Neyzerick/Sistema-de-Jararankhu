import { EstadoPedido } from '@/components/estado-pedido';
import { useMemo, useState } from 'react';
import { Bell, CheckCircle2, ChevronDown, Clock3, Coffee, Receipt, RefreshCw, Search, ShoppingBag, Users, X } from 'lucide-react';
import { obtenerEtiquetaGrupo, esVentaExterna } from '@/lib/hora-estadia';
import { DetalleGrupo } from './detalle-grupo';
import type { EstadoPedidos } from './use-pedidos';
import { estadoYapa } from './estado-yapa';
import { AvisosYapa } from './avisos-yapa';

export function PanelGrupos({ pedidos }: { pedidos: EstadoPedidos }) {
  const {
    grupos,
    grupoSeleccionado,
    cargando,
    aviso,
    establecerAviso,
    panelMovil,
    avisoPedidoListo,
    avisarPedidoListo: establecerListoAviso,
    cargarDatos,
    alternarGrupo: alternarGrupoVisible,
  } = pedidos;
  const [busquedaGrupos, establecerGrupoBusqueda] = useState('');
  const gruposFiltrados = useMemo(() => {
    if (!busquedaGrupos.trim()) return grupos;
    const consulta = busquedaGrupos.toLowerCase();
    return grupos.filter(
      (g) =>
        obtenerEtiquetaGrupo(g).toLowerCase().includes(consulta) ||
        g.attendedBy.username.toLowerCase().includes(consulta),
    );
  }, [grupos, busquedaGrupos]);

  return (
    <div
      className={`${panelMovil === 'groups' ? 'flex' : 'hidden'
        } lg:flex flex-col w-full lg:w-1/2 bg-[#0d1528] min-h-0 overflow-hidden`}
    >
      {/* Encabezado */}
      <div className="px-5 pt-1 pb-3 border-b border-slate-700/40">
        <div className="flex items-center justify-between mb-1">
          <h1 className="text-base font-black text-white tracking-tight flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#5ec3f5]" /> Consumos y Pedidos
          </h1>
          <button
            type="button"
            onClick={() => cargarDatos()}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
            title="Actualizar grupos"
            aria-label="Actualizar grupos"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
        <p className="text-xs text-slate-400">
          {grupos.length} grupo{grupos.length !== 1 ? 's' : ''} activo{grupos.length !== 1 ? 's' : ''}
        </p>
      </div>

      {/* Alerta flotante cuando el chef preparó pedidos */}
      {avisoPedidoListo && (
        <div className="mx-4 mt-3 flex items-center justify-between rounded-2xl border border-estado-listo/60 bg-estado-listo/15 p-3 text-xs font-bold text-emerald-200 shadow-[0_0_25px_rgba(16,185,129,0.35)] animate-pulse">
          <div className="flex items-center gap-2.5">
            <Bell className="h-5 w-5 text-estado-listo animate-bounce shrink-0" />
            <div>
              <p className="text-xs font-black text-white">¡NUEVO PEDIDO PREPARADO!</p>
              <p className="text-[11px] text-estado-listo">
                El chef terminó un pedido para <span className="font-black underline">{avisoPedidoListo}</span>. ¡Listo para entregar!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => establecerListoAviso(null)}
            className="ml-2 rounded-lg p-1 text-emerald-400 hover:bg-white/10"
            aria-label="Cerrar notificación"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Búsqueda de grupos */}
      <div className="px-4 pt-3 pb-2">
        <div className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-2xl border border-white/10">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <input
            type="text"
            placeholder="Buscar grupo o mesero..."
            value={busquedaGrupos}
            onChange={(e) => establecerGrupoBusqueda(e.target.value)}
            className="bg-transparent! shadow-none! focus:outline-hidden text-xs font-semibold text-slate-200 placeholder-slate-500 focus:outline-none w-full"
          />
        </div>
      </div>

      {/* Feedback Banner */}
      {aviso && (
        <div
          className={`mx-4 mb-2 flex items-center justify-between px-3 py-2 rounded-2xl text-xs font-bold ${aviso.type === 'success'
            ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/40'
            : 'bg-rose-900/60 text-rose-300 border border-rose-700/40'
            }`}
        >
          <span className="truncate">{aviso.message}</span>
          <button
            type="button"
            onClick={() => establecerAviso(null)}
            className="ml-2 shrink-0 rounded-lg p-1 transition hover:bg-black/20"
            aria-label="Cerrar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Lista de Grupos y sus Pedidos */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {cargando && grupos.length === 0 ? (
          <div className="text-center py-12 text-xs text-slate-500">Cargando grupos...</div>
        ) : gruposFiltrados.length === 0 ? (
          <div className="text-center py-12 space-y-2">
            <Users className="mx-auto h-8 w-8 text-slate-600" />
            <p className="text-xs text-slate-400 font-bold">No hay grupos activos</p>
            <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
              Los grupos se registran desde el módulo de Estadías y Tiempo.
            </p>
          </div>
        ) : (
          gruposFiltrados.map((grupo) => {
            const expandido = grupoSeleccionado?.id === grupo.id;

            // ── Caso 1: GRUPO DESPLEGADO CON SU COMANDA / PEDIDO ──
            if (expandido) {
              return <DetalleGrupo key={grupo.id} grupo={grupo} pedidos={pedidos} />;
            }

            // ── Caso 2: GRUPO CONTRAÍDO / COLAPSADO (fila estándar) ──
            const pedidosDelGrupo = grupo.orders || [];
            const todosElementos = pedidosDelGrupo.flatMap((o) => o.items);
            // Una comanda creada pero sin sentAt aún no llegó a cocina. Debe
            // tener prioridad visual sobre los estados de preparación, para
            // que el mesero no crea que el chef ya recibió el pedido.
            const tienePedidoPendienteConfirmacion = pedidosDelGrupo.some(
              (pedido) => !pedido.sentAt && pedido.items.length > 0,
            );
            const totalElementosListos = todosElementos.filter((i) => i.status === 'LISTO').length;
            const totalElementosEnPreparacion = todosElementos.filter((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE').length;
            const pedidoParcialmenteListo = totalElementosListos > 0 && totalElementosEnPreparacion > 0;
            const pedidoCompletoListo = totalElementosListos > 0 && totalElementosEnPreparacion === 0;
            const esPedidoListo = totalElementosListos > 0;
            const todosEntregados = todosElementos.length > 0 && todosElementos.every((i) => i.status === 'ENTREGADO' || i.status === 'CANCELADO');
            const todosCancelados = todosEntregados && todosElementos.every((i) => i.status === 'CANCELADO');
            const cantidadTotalElementos = todosElementos.reduce((s, i) => s + i.quantity, 0);
            const horaGrupo = obtenerEtiquetaGrupo(grupo);
            const ventaExterna = esVentaExterna(grupo);
            const registroPendiente = grupo.status === 'PENDIENTE';

            return (
              <div
                key={grupo.id}
                onClick={() => alternarGrupoVisible(grupo)}
                className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer ${esPedidoListo
                  ? 'border-estado-listo/65 bg-estado-listo/10 ring-1 ring-estado-listo/35'
                  : 'border-white/8 bg-white/4 hover:bg-white/7 hover:border-white/15'
                  }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {registroPendiente ? <Receipt className="h-4 w-4 text-amber-300 shrink-0" /> : <Clock3 className="h-4 w-4 text-[#38bdf8] shrink-0" />}
                      <p className="text-xl font-black text-white tracking-tight">{horaGrupo}</p>
                      <span className="text-[11px] text-slate-400 font-semibold inline-flex items-center gap-1 bg-white/5 px-2 py-0.5 rounded-md">
                        {ventaExterna
                          ? <><ShoppingBag aria-hidden="true" className="h-3 w-3" /> Venta externa</>
                          : <><Users className="h-3 w-3" /> {grupo.peopleCount}</>}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <div className="flex flex-col items-end gap-1">
                      {registroPendiente ? (
                        <EstadoPedido estado="PENDIENTE" etiqueta="Pedido previo" claseCss="rounded-full px-2 py-0.5 text-[10px] font-bold" />
                      ) : tienePedidoPendienteConfirmacion ? (
                        <EstadoPedido estado="PENDIENTE" etiqueta="Por confirmar" claseCss="rounded-full px-2 py-0.5 text-[10px] font-bold" />
                      ) : pedidoCompletoListo ? (
                        <EstadoPedido estado="LISTO" etiqueta={`¡Todo Listo (${totalElementosListos})!`} claseCss="rounded-full px-2 py-0.5 text-[10px] font-bold animate-pulse" />
                      ) : pedidoParcialmenteListo ? (
                        <>
                          <EstadoPedido estado="LISTO" etiqueta={`Listo (${totalElementosListos})`} claseCss="rounded-full px-2 py-0.5 text-[10px] font-bold" />
                          <EstadoPedido estado="EN_PREPARACION" etiqueta={`En cocina (${totalElementosEnPreparacion})`} claseCss="rounded-full px-2 py-0.5 text-[10px] font-bold" />
                        </>
                      ) : totalElementosEnPreparacion > 0 ? (
                        <EstadoPedido estado="EN_PREPARACION" etiqueta={`En cocina (${totalElementosEnPreparacion})`} claseCss="rounded-full px-2 py-0.5 text-[10px] font-bold" />
                      ) : todosEntregados ? (
                        <EstadoPedido estado={todosCancelados ? 'CANCELADO' : 'ENTREGADO'} claseCss="rounded-full px-2 py-0.5 text-[10px] font-bold" />
                      ) : cantidadTotalElementos > 0 ? (
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-white/10 text-slate-300">
                          {cantidadTotalElementos} ítem{cantidadTotalElementos !== 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                          Sin pedido
                        </span>
                      )}
                      {!ventaExterna && (grupo.pendingComplimentary ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-menu-cortesia">
                          <Coffee className="h-3 w-3" /> Falta cortesía
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" /> Cortesías pedidas
                        </span>
                      ))}
                      {!ventaExterna && <AvisosYapa {...estadoYapa(grupo, pedidos.horaCalculoYapa)} />}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        alternarGrupoVisible(grupo);
                      }}
                      className="flex items-center gap-1 rounded-xl bg-white/10 hover:bg-[#086CA2] hover:text-white px-3 py-1.5 text-xs font-bold text-slate-200 transition shadow-sm"
                    >
                      <span>Ver</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
