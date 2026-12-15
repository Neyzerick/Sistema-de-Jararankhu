import { obtenerEtiquetaGrupo, esVentaExterna } from '@/lib/hora-estadia';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { consultarApi } from '@/lib/cliente-api';
import { obtenerMensajeError } from '@/lib/errores';
import type { DatosProductoPedido, DatosPedido, GrupoActivo, DatosProductoMenu, EdicionProducto } from './tipos-pedido';
import { obtenerAvanceProducto } from './avance-pedido';

function contarCortesias(pedidos: DatosPedido[]) {
  return pedidos.flatMap(pedido => pedido.items)
    .reduce((total, elemento) => total + (elemento.isComplimentary && !elemento.yapaMemberId ? elemento.quantity : 0), 0);
}

function incluirPedido(pedidos: DatosPedido[], actualizado: DatosPedido) {
  return [...pedidos.filter(pedido => pedido.id !== actualizado.id), actualizado];
}

export function usePedidos() {
  const navegador = useRouter();
  // Estado global
  const [grupos, establecerGrupos] = useState<GrupoActivo[]>([]);
  const [productosMenu, establecerProductosMenu] = useState<DatosProductoMenu[]>([]);
  const [horaCalculoYapa, establecerHoraCalculoYapa] = useState(Date.now);
  const [cargando, establecerCargando] = useState(true);
  const [aviso, establecerAviso] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Grupo seleccionado (panel lateral de pedido)
  const [idSeleccionado, seleccionarId] = useState<string | null>(null);
  const grupoSeleccionado = grupos.find(grupo => grupo.id === idSeleccionado) ?? null;
  const pedidoActual = grupoSeleccionado?.order ?? null;
  const [idGrupoCargando, establecerGrupoCargando] = useState<string | null>(null);
  const cargandoPedido = idGrupoCargando !== null && idGrupoCargando === idSeleccionado;

  const [idProductoAgregando, establecerProductoAgregando] = useState<number | null>(null);
  const [enviandoPedido, establecerEnviandoPedido] = useState(false);
  const [iniciandoEstadia, establecerIniciandoEstadia] = useState(false);
  const [cancelandoRegistro, establecerCancelandoRegistro] = useState(false);

  const [idProductoEnEdicion, establecerProductoEnEdicion] = useState<string | null>(null);
  const productoEnEdicion = pedidoActual?.items.find(elemento => elemento.id === idProductoEnEdicion);

  // Panel visible en móvil: solo 2 secciones ('groups' para Grupos y Pedidos, 'menu' para el Menú)
  const [panelMovil, establecerPanelMovil] = useState<'groups' | 'menu'>('groups');

  // Notificación de pedido listo
  const [avisoPedidoListo, avisarPedidoListo] = useState<string | null>(null); // stayId del grupo con pedido listo
  const pedidosListosAnteriores = useRef<Set<string>>(new Set()); // orderId de los ya listos
  const versionDatos = useRef(0);

  // ───────────────────────────────────────────────────────────────────────────
  // CARGA DE DATOS
  // ───────────────────────────────────────────────────────────────────────────

  const seleccionInicial = useRef(true);
  const ultimaSolicitud = useRef(0);

  const actualizarPedido = useCallback((pedidoLocal: DatosPedido) => {
    versionDatos.current += 1;
    establecerGrupos(anterior => anterior.map(grupo => {
      if (grupo.id !== pedidoLocal.stayId) return grupo;
      const comandas = incluirPedido(grupo.orders, pedidoLocal);
      return {
        ...grupo, orders: comandas, order: pedidoLocal.sentAt ? null : pedidoLocal,
        pendingComplimentary: !esVentaExterna(grupo) && contarCortesias(comandas) < grupo.peopleCount,
      };
    }));
  }, []);

  const seleccionarGrupo = useCallback(async (grupo: GrupoActivo) => {
    seleccionInicial.current = false;
    seleccionarId(grupo.id);
    establecerProductoEnEdicion(null);
    if (grupo.order || grupo.paymentStatus === 'PAGADO') return;

    // Crear o recuperar el borrador pendiente del grupo.
    try {
      establecerGrupoCargando(grupo.id);
      const pedidoLocal = await consultarApi<DatosPedido>(`/orders/stay/${grupo.id}`, { method: 'POST' });
      actualizarPedido(pedidoLocal);
    } catch (errorCapturado) {
      establecerAviso({ type: 'error', message: obtenerMensajeError(errorCapturado, 'Error al abrir pedido') });
    } finally {
      establecerGrupoCargando(id => id === grupo.id ? null : id);
    }
  }, [actualizarPedido, establecerProductoEnEdicion, establecerAviso]);

  const cargarDatos = useCallback(async (enSegundoPlano = false) => {
    const idCarga = ++ultimaSolicitud.current;
    const versionInicial = versionDatos.current;
    try {
      if (!enSegundoPlano) establecerCargando(true);
      const [datosGrupos, datosMenu] = await Promise.all([
        consultarApi<GrupoActivo[]>('/orders/active-groups'),
        consultarApi<DatosProductoMenu[]>('/orders/menu'),
      ]);
      // Un refresco iniciado antes de guardar un ítem no debe restaurar el
      // borrador antiguo cuando su respuesta llega después.
      if (versionInicial !== versionDatos.current || idCarga !== ultimaSolicitud.current) return;
      establecerGrupos(datosGrupos);
      establecerHoraCalculoYapa(Date.now());
      establecerProductosMenu(datosMenu);

      // Detectar nuevos pedidos LISTO para notificar al mesero
      const idsListosAhora = new Set<string>();
      datosGrupos.forEach((g) => {
        (g.orders || []).forEach((o) => {
          if (o.status === 'LISTO') idsListosAhora.add(o.id);
        });
      });
      const listosAnteriores = pedidosListosAnteriores.current;
      const recienListos = [...idsListosAhora].filter((id) => !listosAnteriores.has(id));
      if (recienListos.length > 0) {
        // Sonido de notificación
        try { new Audio('/sounds/notification.mp3').play().catch(() => { }); } catch { }
        // Encontrar el grupo de ese pedido para el alerta
        const grupoConAviso = datosGrupos.find((g) =>
          (g.orders || []).some((o) => recienListos.includes(o.id)),
        );
        if (grupoConAviso) avisarPedidoListo(obtenerEtiquetaGrupo(grupoConAviso));
      }
      pedidosListosAnteriores.current = idsListosAhora;

      if (seleccionInicial.current) {
        seleccionInicial.current = false;
        // Si venimos redirigidos desde Caja tras registrar grupo (?stayId=...)
        const parametros = new URLSearchParams(window.location.search);
        const parametroIdEstadia = parametros.get('stayId');
        if (parametroIdEstadia) {
          const destino = datosGrupos.find((g) => g.id === parametroIdEstadia);
          if (destino) {
            seleccionarGrupo(destino);
            establecerPanelMovil(destino.paymentStatus === 'PAGADO' ? 'groups' : 'menu');
          }
        }
      }
    } catch (errorCapturado) {
      if (idCarga === ultimaSolicitud.current && versionInicial === versionDatos.current) {
        establecerAviso({ type: 'error', message: obtenerMensajeError(errorCapturado, 'Error al cargar datos') });
      }
    } finally {
      if (idCarga === ultimaSolicitud.current) establecerCargando(false);
    }
  }, [seleccionarGrupo, avisarPedidoListo, establecerPanelMovil, establecerAviso]);

  useEffect(() => {
    void cargarDatos();
    const intervalo = setInterval(() => void cargarDatos(true), 10000);
    return () => {
      clearInterval(intervalo);
      ultimaSolicitud.current += 1;
    };
  }, [cargarDatos]);

  // Auto-limpiar alerta de pedido listo tras 8 segundos
  useEffect(() => {
    if (avisoPedidoListo) {
      const t = setTimeout(() => avisarPedidoListo(null), 8000);
      return () => clearTimeout(t);
    }
  }, [avisoPedidoListo]);

  // ───────────────────────────────────────────────────────────────────────────
  // SELECCIÓN Y DESPLIEGUE DE GRUPO → ABRIR PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  // Alternar / desplegar grupo (acordeón)
  const alternarGrupo = async (grupo: GrupoActivo) => {
    if (grupoSeleccionado?.id === grupo.id) {
      seleccionarId(null);
      establecerProductoEnEdicion(null);
      return;
    }
    seleccionarGrupo(grupo);
  };

  // ───────────────────────────────────────────────────────────────────────────
  // AGREGAR ÍTEM AL PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  const agregarProducto = async (productoDelMenu: DatosProductoMenu, esCortesia = false, yapa = false) => {
    if (!grupoSeleccionado) {
      establecerAviso({
        type: 'error',
        message: 'Por favor selecciona o despliega un grupo a la derecha para cargar bebidas.',
      });
      return;
    }

    let ordenDestino = pedidoActual;

    // Si aún no se había cargado/creado el pedido
    if (!ordenDestino) {
      try {
        establecerGrupoCargando(grupoSeleccionado.id);
        ordenDestino = await consultarApi<DatosPedido>(`/orders/stay/${grupoSeleccionado.id}`, { method: 'POST' });
        actualizarPedido(ordenDestino);
      } catch (errorCapturado) {
        establecerAviso({ type: 'error', message: obtenerMensajeError(errorCapturado, 'Error al preparar pedido del grupo') });
        return;
      } finally {
        establecerGrupoCargando(id => id === grupoSeleccionado.id ? null : id);
      }
    }

    establecerProductoAgregando(productoDelMenu.id);
    try {
      const actualizadoLocal = await consultarApi<DatosPedido>(`/orders/${ordenDestino.id}/items`, {
        method: 'POST',
        body: JSON.stringify({
          menuItemId: productoDelMenu.id,
          quantity: 1,
          isComplimentary: esCortesia,
          ...(yapa && { yapa }),
        }),
      });
      actualizarPedido(actualizadoLocal);

      // En móvil, al completar el cupo de cortesías se muestra de inmediato el
      // pedido del grupo. Así el usuario puede revisarlo o enviarlo sin
      // tener que buscar y presionar manualmente «Ver pedido».
      if (esCortesia && typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
        if (contarCortesias(incluirPedido(grupoSeleccionado.orders, actualizadoLocal)) >= grupoSeleccionado.peopleCount) {
          establecerPanelMovil('groups');
        }
      }
    } catch (errorCapturado) {
      establecerAviso({ type: 'error', message: obtenerMensajeError(errorCapturado, 'Error al agregar ítem') });
      if (yapa) void cargarDatos(true);
    } finally {
      establecerProductoAgregando(null);
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // ELIMINAR ÍTEM
  // ───────────────────────────────────────────────────────────────────────────

  const quitarProducto = async (idElemento: string) => {
    if (!pedidoActual) return;
    try {
      const actualizadoLocal = await consultarApi<DatosPedido>(`/orders/${pedidoActual.id}/items/${idElemento}`, {
        method: 'DELETE',
      });
      actualizarPedido(actualizadoLocal);
    } catch (errorCapturado) {
      establecerAviso({ type: 'error', message: obtenerMensajeError(errorCapturado, 'Error al eliminar ítem') });
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // EDITAR ÍTEM (cantidad / notas)
  // ───────────────────────────────────────────────────────────────────────────

  const abrirEdicion = (elemento: DatosProductoPedido) => establecerProductoEnEdicion(elemento.id);

  const guardarEdicion = async (productoEnEdicion: DatosProductoPedido, formularioEdicion: EdicionProducto) => {
    if (pedidoActual?.id !== productoEnEdicion.orderId) return;
    try {
      const actualizadoLocal = await consultarApi<DatosPedido>(
        `/orders/${pedidoActual.id}/items/${productoEnEdicion.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            quantity: formularioEdicion.quantity,
            upsizeQuantity: formularioEdicion.upsizeQuantity,
            notes: formularioEdicion.notes || undefined,
          }),
        },
      );
      actualizarPedido(actualizadoLocal);
      establecerProductoEnEdicion(null);
    } catch (errorCapturado) {
      void cargarDatos(true);
      return obtenerMensajeError(errorCapturado, 'Error al actualizar ítem');
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // ENVIAR PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  const enviarACocina = async () => {
    if (!pedidoActual || enviandoPedido || idProductoAgregando !== null) return;
    establecerEnviandoPedido(true);
    try {
      const actualizadoLocal = await consultarApi<DatosPedido>(`/orders/${pedidoActual.id}/send-to-kitchen`, {
        method: 'POST',
      });
      actualizarPedido(actualizadoLocal);
      establecerAviso({ type: 'success', message: `¡Pedido #${actualizadoLocal.batchNumber} enviado!` });
      await cargarDatos(true);
    } catch (errorCapturado) {
      establecerAviso({ type: 'error', message: obtenerMensajeError(errorCapturado, 'Error al enviar el pedido') });
    } finally {
      establecerEnviandoPedido(false);
    }
  };

  // El backend inicia la estadía y, si hay borrador, envía la primera comanda en la misma operación.
  const iniciarEstadia = async () => {
    if (!grupoSeleccionado || grupoSeleccionado.status !== 'PENDIENTE' || iniciandoEstadia) return;
    try {
      establecerIniciandoEstadia(true);
      const ventaExterna = esVentaExterna(grupoSeleccionado);
      const resultado = await consultarApi<{ sentOrder: { itemCount: number; batchNumber: number } | null }>(`/stays/${grupoSeleccionado.id}/start`, { method: 'POST' });
      establecerAviso({
        type: 'success',
        message: resultado.sentOrder
          ? `${ventaExterna ? 'Venta externa confirmada' : 'Estadía iniciada'} y pedido #${resultado.sentOrder.batchNumber} enviado (${resultado.sentOrder.itemCount} ítems).`
          : ventaExterna ? 'Venta externa confirmada.' : 'Estadía iniciada. El tiempo ya está corriendo.',
      });
      await cargarDatos(true);
    } catch (errorCapturado) {
      establecerAviso({ type: 'error', message: obtenerMensajeError(errorCapturado, esVentaExterna(grupoSeleccionado) ? 'No se pudo confirmar el pedido' : 'No se pudo iniciar la estadía') });
    } finally {
      establecerIniciandoEstadia(false);
    }
  };

  const cancelarRegistroPendiente = async () => {
    if (!grupoSeleccionado || grupoSeleccionado.status !== 'PENDIENTE' || cancelandoRegistro) return;
    try {
      establecerCancelandoRegistro(true);
      await consultarApi(`/stays/${grupoSeleccionado.id}/registration`, { method: 'DELETE' });
      seleccionarId(null);
      establecerProductoEnEdicion(null);
      establecerAviso({ type: 'success', message: 'Registro provisional cancelado. No quedó ninguna estadía ni pedido activo.' });
      if (esVentaExterna(grupoSeleccionado)) {
        versionDatos.current += 1;
        establecerGrupos(actual => actual.filter(grupo => grupo.id !== grupoSeleccionado.id));
        establecerPanelMovil('groups');
        navegador.replace('/dashboard/orders');
      } else {
        navegador.push('/dashboard/cash');
      }
    } catch (errorCapturado) {
      establecerAviso({ type: 'error', message: obtenerMensajeError(errorCapturado, 'No se pudo cancelar el registro provisional') });
    } finally {
      establecerCancelandoRegistro(false);
    }
  };

  // El mesero entrega lo que ya está listo, aunque cocina siga preparando parte
  // de la tanda. Cada producto envía sus totales acumulados por tamaño. La
  // diferencia con lo entregado antes es la cantidad que se anuncia al mesero.
  const entregarUnidadesPreparadas = async (pedidoLocal: DatosPedido) => {
    const elementosListosParaEntrega = pedidoLocal.items.filter((elemento) => obtenerAvanceProducto(elemento).readyToDeliver > 0);
    if (elementosListosParaEntrega.length === 0) return;

    try {
      await Promise.all(elementosListosParaEntrega.map((elemento) =>
        consultarApi<DatosPedido>(`/orders/${pedidoLocal.id}/items/${elemento.id}/fulfillment`, {
          method: 'PATCH',
          body: JSON.stringify({
            preparedRegularQuantity: elemento.preparedRegularQuantity,
            preparedUpsizeQuantity: elemento.preparedUpsizeQuantity,
            deliveredRegularQuantity: elemento.preparedRegularQuantity,
            deliveredUpsizeQuantity: elemento.preparedUpsizeQuantity,
          }),
        }),
      ));
      const totalUnidadesEntregadas = elementosListosParaEntrega.reduce(
        (suma, elemento) => suma + obtenerAvanceProducto(elemento).readyToDeliver,
        0,
      );
      establecerAviso({ type: 'success', message: `¡${totalUnidadesEntregadas} unidades preparadas entregadas a la mesa!` });
      await cargarDatos(true);
    } catch (errorCapturado) {
      establecerAviso({ type: 'error', message: obtenerMensajeError(errorCapturado, 'Error al entregar los productos preparados') });
    }
  };

  const totalCortesiasSolicitadas = contarCortesias(grupoSeleccionado?.orders ?? []);

  const maximoCortesias = esVentaExterna(grupoSeleccionado) ? 0 : grupoSeleccionado?.peopleCount ?? 0;
  const cortesiasRestantes = Math.max(0, maximoCortesias - totalCortesiasSolicitadas);

  return {
    grupos,
    horaCalculoYapa,
    productosMenu,
    cargando,
    aviso,
    establecerAviso,
    grupoSeleccionado,
    pedidoActual,
    cargandoPedido,
    idProductoAgregando,
    enviandoPedido,
    iniciandoEstadia,
    cancelandoRegistro,
    productoEnEdicion,
    establecerProductoEnEdicion,
    panelMovil,
    establecerPanelMovil,
    avisoPedidoListo,
    avisarPedidoListo,
    cargarDatos,
    alternarGrupo,
    agregarProducto,
    quitarProducto,
    abrirEdicion,
    guardarEdicion,
    enviarACocina,
    iniciarEstadia,
    cancelarRegistroPendiente,
    entregarUnidadesPreparadas,
    totalCortesiasSolicitadas,
    maximoCortesias,
    cortesiasRestantes,
  };
}

export type EstadoPedidos = ReturnType<typeof usePedidos>;
