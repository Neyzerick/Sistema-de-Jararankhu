import { getGroupLabel, isExternalSale } from '@/lib/hora-estadia';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import type { OrderItemData, OrderData, ActiveGroupData, MenuItemData, EdicionProducto } from './tipos-pedido';
import { getItemFulfillment } from './avance-pedido';

function contarCortesias(pedidos: OrderData[]) {
  return pedidos.flatMap(pedido => pedido.items)
    .reduce((total, item) => total + (item.isComplimentary && !item.yapaMemberId ? item.quantity : 0), 0);
}

function incluirPedido(pedidos: OrderData[], actualizado: OrderData) {
  return [...pedidos.filter(pedido => pedido.id !== actualizado.id), actualizado];
}

export function usePedidos() {
  const router = useRouter();
  // Estado global
  const [groups, setGroups] = useState<ActiveGroupData[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemData[]>([]);
  const [yapaNow, setYapaNow] = useState(Date.now);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Grupo seleccionado (panel lateral de pedido)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedGroup = groups.find(group => group.id === selectedId) ?? null;
  const currentOrder = selectedGroup?.order ?? null;
  const [loadingGroupId, setLoadingGroupId] = useState<string | null>(null);
  const orderLoading = loadingGroupId !== null && loadingGroupId === selectedId;

  const [addingItemId, setAddingItemId] = useState<number | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isStartingStay, setIsStartingStay] = useState(false);
  const [isCancellingRegistration, setIsCancellingRegistration] = useState(false);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const editingItem = currentOrder?.items.find(item => item.id === editingItemId);

  // Panel visible en móvil: solo 2 secciones ('groups' para Grupos y Pedidos, 'menu' para el Menú)
  const [mobilePane, setMobilePane] = useState<'groups' | 'menu'>('groups');

  // Notificación de pedido listo
  const [readyAlert, setReadyAlert] = useState<string | null>(null); // stayId del grupo con pedido listo
  const prevReadyOrdersRef = useRef<Set<string>>(new Set()); // orderId de los ya listos
  const dataVersionRef = useRef(0);

  // ───────────────────────────────────────────────────────────────────────────
  // CARGA DE DATOS
  // ───────────────────────────────────────────────────────────────────────────

  const initialSelection = useRef(true);
  const latestLoad = useRef(0);

  const actualizarPedido = useCallback((order: OrderData) => {
    dataVersionRef.current += 1;
    setGroups(prev => prev.map(group => {
      if (group.id !== order.stayId) return group;
      const orders = incluirPedido(group.orders, order);
      return {
        ...group, orders, order: order.sentAt ? null : order,
        pendingComplimentary: !isExternalSale(group) && contarCortesias(orders) < group.peopleCount,
      };
    }));
  }, []);

  const handleSelectGroup = useCallback(async (group: ActiveGroupData) => {
    initialSelection.current = false;
    setSelectedId(group.id);
    setEditingItemId(null);
    if (group.order) return;

    // Crear / obtener el batch PENDIENTE actual
    try {
      setLoadingGroupId(group.id);
      const order = await apiFetch<OrderData>(`/orders/stay/${group.id}`, { method: 'POST' });
      actualizarPedido(order);
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al abrir pedido') });
    } finally {
      setLoadingGroupId(id => id === group.id ? null : id);
    }
  }, [actualizarPedido, setEditingItemId, setFeedback]);

  const loadData = useCallback(async (silent = false) => {
    const loadId = ++latestLoad.current;
    const versionAtStart = dataVersionRef.current;
    try {
      if (!silent) setIsLoading(true);
      const [groupsData, menuData] = await Promise.all([
        apiFetch<ActiveGroupData[]>('/orders/active-groups'),
        apiFetch<MenuItemData[]>('/orders/menu'),
      ]);
      // Un refresco iniciado antes de guardar un ítem no debe restaurar el
      // borrador antiguo cuando su respuesta llega después.
      if (versionAtStart !== dataVersionRef.current || loadId !== latestLoad.current) return;
      setGroups(groupsData);
      setYapaNow(Date.now());
      setMenuItems(menuData);

      // Detectar nuevos pedidos LISTO para notificar al mesero
      const nowReadyIds = new Set<string>();
      groupsData.forEach((g) => {
        (g.orders || []).forEach((o) => {
          if (o.status === 'LISTO') nowReadyIds.add(o.id);
        });
      });
      const prevReady = prevReadyOrdersRef.current;
      const newlyReady = [...nowReadyIds].filter((id) => !prevReady.has(id));
      if (newlyReady.length > 0) {
        // Sonido de notificación
        try { new Audio('/sounds/notification.mp3').play().catch(() => { }); } catch { }
        // Encontrar el grupo de ese pedido para el alerta
        const alertGroup = groupsData.find((g) =>
          (g.orders || []).some((o) => newlyReady.includes(o.id)),
        );
        if (alertGroup) setReadyAlert(getGroupLabel(alertGroup));
      }
      prevReadyOrdersRef.current = nowReadyIds;

      if (initialSelection.current) {
        initialSelection.current = false;
        // Si venimos redirigidos desde Caja tras registrar grupo (?stayId=...)
        const params = new URLSearchParams(window.location.search);
        const stayIdParam = params.get('stayId');
        if (stayIdParam) {
          const target = groupsData.find((g) => g.id === stayIdParam);
          if (target) {
            handleSelectGroup(target);
            setMobilePane('menu');
          }
        }
      }
    } catch (err) {
      if (loadId === latestLoad.current && versionAtStart === dataVersionRef.current) {
        setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al cargar datos') });
      }
    } finally {
      if (loadId === latestLoad.current) setIsLoading(false);
    }
  }, [handleSelectGroup, setReadyAlert, setMobilePane, setFeedback]);

  useEffect(() => {
    void loadData();
    const interval = setInterval(() => void loadData(true), 10000);
    return () => {
      clearInterval(interval);
      latestLoad.current += 1;
    };
  }, [loadData]);

  // Auto-limpiar alerta de pedido listo tras 8 segundos
  useEffect(() => {
    if (readyAlert) {
      const t = setTimeout(() => setReadyAlert(null), 8000);
      return () => clearTimeout(t);
    }
  }, [readyAlert]);

  // ───────────────────────────────────────────────────────────────────────────
  // SELECCIÓN Y DESPLIEGUE DE GRUPO → ABRIR PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  // Alternar / desplegar grupo (acordeón)
  const handleToggleGroup = async (group: ActiveGroupData) => {
    if (selectedGroup?.id === group.id) {
      setSelectedId(null);
      setEditingItemId(null);
      return;
    }
    handleSelectGroup(group);
  };

  // ───────────────────────────────────────────────────────────────────────────
  // AGREGAR ÍTEM AL PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  const handleAddItem = async (menuItem: MenuItemData, isComplimentary = false, yapa = false) => {
    if (!selectedGroup) {
      setFeedback({
        type: 'error',
        message: 'Por favor selecciona o despliega un grupo a la derecha para cargar bebidas.',
      });
      return;
    }

    let targetOrder = currentOrder;

    // Si aún no se había cargado/creado el pedido
    if (!targetOrder) {
      try {
        setLoadingGroupId(selectedGroup.id);
        targetOrder = await apiFetch<OrderData>(`/orders/stay/${selectedGroup.id}`, { method: 'POST' });
        actualizarPedido(targetOrder);
      } catch (err) {
        setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al preparar pedido del grupo') });
        return;
      } finally {
        setLoadingGroupId(id => id === selectedGroup.id ? null : id);
      }
    }

    setAddingItemId(menuItem.id);
    try {
      const updated = await apiFetch<OrderData>(`/orders/${targetOrder.id}/items`, {
        method: 'POST',
        body: JSON.stringify({
          menuItemId: menuItem.id,
          quantity: 1,
          isComplimentary,
          ...(yapa && { yapa }),
        }),
      });
      actualizarPedido(updated);

      // En móvil, al completar el cupo de cortesías se muestra de inmediato el
      // pedido del grupo. Así el usuario puede revisarlo o enviarlo sin
      // tener que buscar y presionar manualmente «Ver pedido».
      if (isComplimentary && typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
        if (contarCortesias(incluirPedido(selectedGroup.orders, updated)) >= selectedGroup.peopleCount) {
          setMobilePane('groups');
        }
      }
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al agregar ítem') });
      if (yapa) void loadData(true);
    } finally {
      setAddingItemId(null);
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // ELIMINAR ÍTEM
  // ───────────────────────────────────────────────────────────────────────────

  const handleRemoveItem = async (itemId: string) => {
    if (!currentOrder) return;
    try {
      const updated = await apiFetch<OrderData>(`/orders/${currentOrder.id}/items/${itemId}`, {
        method: 'DELETE',
      });
      actualizarPedido(updated);
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al eliminar ítem') });
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // EDITAR ÍTEM (cantidad / notas)
  // ───────────────────────────────────────────────────────────────────────────

  const handleOpenEdit = (item: OrderItemData) => setEditingItemId(item.id);

  const handleSaveEdit = async (editingItem: OrderItemData, editForm: EdicionProducto) => {
    if (currentOrder?.id !== editingItem.orderId) return;
    try {
      const updated = await apiFetch<OrderData>(
        `/orders/${currentOrder.id}/items/${editingItem.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            quantity: editForm.quantity,
            upsizeQuantity: editForm.upsizeQuantity,
            notes: editForm.notes || undefined,
          }),
        },
      );
      actualizarPedido(updated);
      setEditingItemId(null);
    } catch (err) {
      void loadData(true);
      return getErrorMessage(err, 'Error al actualizar ítem');
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // ENVIAR PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  const handleSendToKitchen = async () => {
    if (!currentOrder || isSending || addingItemId !== null) return;
    setIsSending(true);
    try {
      const updated = await apiFetch<OrderData>(`/orders/${currentOrder.id}/send-to-kitchen`, {
        method: 'POST',
      });
      actualizarPedido(updated);
      setFeedback({ type: 'success', message: `¡Pedido #${updated.batchNumber} enviado!` });
      await loadData(true);
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al enviar el pedido') });
    } finally {
      setIsSending(false);
    }
  };

  const handleStartStay = async () => {
    if (!selectedGroup || selectedGroup.status !== 'PENDIENTE' || isStartingStay) return;
    try {
      setIsStartingStay(true);
      const externalSale = isExternalSale(selectedGroup);
      const result = await apiFetch<{ sentOrder: { itemCount: number; batchNumber: number } | null }>(`/stays/${selectedGroup.id}/start`, { method: 'POST' });
      setFeedback({
        type: 'success',
        message: result.sentOrder
          ? `${externalSale ? 'Venta externa confirmada' : 'Estadía iniciada'} y pedido #${result.sentOrder.batchNumber} enviado (${result.sentOrder.itemCount} ítems).`
          : externalSale ? 'Venta externa confirmada.' : 'Estadía iniciada. El tiempo ya está corriendo.',
      });
      await loadData(true);
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, isExternalSale(selectedGroup) ? 'No se pudo confirmar el pedido' : 'No se pudo iniciar la estadía') });
    } finally {
      setIsStartingStay(false);
    }
  };

  const handleCancelPendingRegistration = async () => {
    if (!selectedGroup || selectedGroup.status !== 'PENDIENTE' || isCancellingRegistration) return;
    try {
      setIsCancellingRegistration(true);
      await apiFetch(`/stays/${selectedGroup.id}/registration`, { method: 'DELETE' });
      setSelectedId(null);
      setEditingItemId(null);
      setFeedback({ type: 'success', message: 'Registro provisional cancelado. No quedó ninguna estadía ni pedido activo.' });
      router.push('/dashboard/cash');
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'No se pudo cancelar el registro provisional') });
    } finally {
      setIsCancellingRegistration(false);
    }
  };

  const handleDeliverAllPreparedUnits = async (order: OrderData) => {
    const itemsReadyForDelivery = order.items.filter((item) => getItemFulfillment(item).readyToDeliver > 0);
    if (itemsReadyForDelivery.length === 0) return;

    try {
      await Promise.all(itemsReadyForDelivery.map((item) =>
        apiFetch<OrderData>(`/orders/${order.id}/items/${item.id}/fulfillment`, {
          method: 'PATCH',
          body: JSON.stringify({
            preparedRegularQuantity: item.preparedRegularQuantity,
            preparedUpsizeQuantity: item.preparedUpsizeQuantity,
            deliveredRegularQuantity: item.preparedRegularQuantity,
            deliveredUpsizeQuantity: item.preparedUpsizeQuantity,
          }),
        }),
      ));
      const totalDelivered = itemsReadyForDelivery.reduce(
        (sum, item) => sum + getItemFulfillment(item).readyToDeliver,
        0,
      );
      setFeedback({ type: 'success', message: `¡${totalDelivered} unidades preparadas entregadas a la mesa!` });
      await loadData(true);
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al entregar los productos preparados') });
    }
  };

  const totalComplimentaryRequested = contarCortesias(selectedGroup?.orders ?? []);

  const maxComplimentary = isExternalSale(selectedGroup) ? 0 : selectedGroup?.peopleCount ?? 0;
  const complimentaryLeft = Math.max(0, maxComplimentary - totalComplimentaryRequested);

  return {
    groups,
    yapaNow,
    menuItems,
    isLoading,
    feedback,
    setFeedback,
    selectedGroup,
    currentOrder,
    orderLoading,
    addingItemId,
    isSending,
    isStartingStay,
    isCancellingRegistration,
    editingItem,
    setEditingItemId,
    mobilePane,
    setMobilePane,
    readyAlert,
    setReadyAlert,
    loadData,
    handleToggleGroup,
    handleAddItem,
    handleRemoveItem,
    handleOpenEdit,
    handleSaveEdit,
    handleSendToKitchen,
    handleStartStay,
    handleCancelPendingRegistration,
    handleDeliverAllPreparedUnits,
    totalComplimentaryRequested,
    maxComplimentary,
    complimentaryLeft,
  };
}

export type EstadoPedidos = ReturnType<typeof usePedidos>;
