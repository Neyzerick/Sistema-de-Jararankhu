'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock3,
  Coffee,
  CupSoda,
  IceCreamBowl,
  GlassWater,
  Leaf,
  Martini,
  Minus,
  Pencil,
  Plus,
  Play,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Snowflake,
  Sprout,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';

// ─────────────────────────────────────────────────────────────────────────────
// INTERFACES
// ─────────────────────────────────────────────────────────────────────────────

interface MenuItemData {
  id: number;
  name: string;
  description?: string;
  category: string;
  subcategory?: string;
  isComplimentary: boolean;
  isAvailable: boolean;
  displayOrder: number;
  price?: number | null;
  imageUrl?: string | null;
}

interface OrderItemData {
  id: string;
  orderId: string;
  menuItemId: number;
  quantity: number;
  upsizeQuantity: number;
  upsizeUnitPrice: number;
  preparedRegularQuantity: number;
  preparedUpsizeQuantity: number;
  deliveredRegularQuantity: number;
  deliveredUpsizeQuantity: number;
  notes?: string;
  isComplimentary: boolean;
  status: string;
  menuItem: MenuItemData;
}

interface OrderData {
  id: string;
  stayId: string;
  batchNumber: number;
  sentAt?: string | null;
  status: string;
  notes?: string;
  user: { id: string; username: string };
  items: OrderItemData[];
}

interface ActiveGroupData {
  id: string;             // stayId
  clientName: string;
  peopleCount: number;
  requestedHours: number;
  startTime: string;
  status: string;
  notes?: string | null;
  attendedBy: { id: string; username: string };
  order: OrderData | null;       // batch PENDIENTE actual (no enviado)
  orders: OrderData[];           // todos los batches
  pendingComplimentary: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

const CATEGORY_LABELS: Record<string, string> = {
  BEBIDA_FRIA: 'Bebidas Frías',
  BEBIDA_CALIENTE: 'Bebidas Calientes',
  // Adicionales
  COCTEL_SIN_ALCOHOL: 'Cócteles sin Alcohol',
  FRAPPE: 'Frappés',
  LICUADO: 'Licuados',
  BEBIDA_CALIENTE_ADICIONAL: 'Bebidas Calientes',
  BEBIDA_EMBOTELLADA: 'Bebidas Embotelladas',
  SANDWICH: 'Sándwiches',
  COMIDA_RAPIDA: 'Comida Rápida',
  SNACK: 'Snacks',
  SNACK_LIQUIDO: 'Snacks Líquidos',
};

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  BEBIDA_FRIA: Snowflake,
  BEBIDA_CALIENTE: Coffee,
};

const SUBCATEGORY_LABELS: Record<string, string> = {
  COCTEL: 'Cocteles de la Casa',
  SODA: 'Sodas Personales',
  FRAPPE: 'Frappes',
  CAFE: 'Café',
  TE: 'Té',
  INFUSION: 'Infusiones',
};

const SUBCATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  COCTEL: Martini,
  SODA: CupSoda,
  FRAPPE: IceCreamBowl,
  CAFE: Coffee,
  TE: Leaf,
  INFUSION: Sprout,
};

const SUBCATEGORY_ORDER: Record<string, number> = {
  COCTEL: 1, SODA: 2, FRAPPE: 3, CAFE: 4, TE: 5, INFUSION: 6,
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDIENTE: { label: 'Pendiente', cls: 'bg-[#EBB744]/15 text-[#fcd34d] border border-[#fbbf24]/35' },
  EN_PREPARACION: { label: 'En preparación', cls: 'bg-[#0387C0]/15 text-[#7dd3fc] border border-[#38bdf8]/35' },
  LISTO: { label: 'Listo', cls: 'bg-[#058148]/20 text-[#6ee7b7] border border-[#34d399]/35' },
  ENTREGADO: { label: 'Entregado', cls: 'bg-white/8 text-slate-300 border border-white/10' },
  CANCELADO: { label: 'Cancelado', cls: 'bg-[#F86A7B]/15 text-[#fda4af] border border-[#fb7185]/35' },
};

function getItemFulfillment(item: OrderItemData) {
  const requestedRegular = item.quantity - item.upsizeQuantity;
  const prepared = item.preparedRegularQuantity + item.preparedUpsizeQuantity;
  const delivered = item.deliveredRegularQuantity + item.deliveredUpsizeQuantity;
  const readyToDeliver = Math.max(0, prepared - delivered);
  const total = item.quantity;
  return {
    requestedRegular,
    prepared,
    delivered,
    readyToDeliver,
    total,
    isFullyPrepared: prepared === total,
    isFullyDelivered: delivered === total,
  };
}

function formatStrict24h(dateStr?: string, fallback = '') {
  if (!dateStr) return fallback;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return fallback || dateStr;
    const hours = d.getHours().toString().padStart(2, '0');
    const minutes = d.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  } catch {
    return fallback || dateStr;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENTE PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────

export default function OrdersPage() {
  const router = useRouter();
  // Estado global
  const [groups, setGroups] = useState<ActiveGroupData[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Grupo seleccionado (panel lateral de pedido)
  const [selectedGroup, setSelectedGroup] = useState<ActiveGroupData | null>(null);
  const [currentOrder, setCurrentOrder] = useState<OrderData | null>(null);
  const [orderLoading, setOrderLoading] = useState(false);

  // Filtros y búsqueda de menú
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategory, setMenuCategory] = useState<'ALL' | 'BEBIDA_FRIA' | 'BEBIDA_CALIENTE'>('ALL');
  const [addingItemId, setAddingItemId] = useState<number | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isStartingStay, setIsStartingStay] = useState(false);
  const [isCancellingRegistration, setIsCancellingRegistration] = useState(false);

  // Tab del panel de menú: cortesía vs adicionales
  const [menuTab, setMenuTab] = useState<'cortesia' | 'adicionales'>('cortesia');
  const [adicionalesSearch, setAdicionalesSearch] = useState('');

  // Modal de edición de ítem
  const [editingItem, setEditingItem] = useState<OrderItemData | null>(null);
  const [editForm, setEditForm] = useState({ quantity: 1, upsizeQuantity: 0, notes: '' });

  // Orden activa search en grupos
  const [groupSearch, setGroupSearch] = useState('');

  // Panel visible en móvil: solo 2 secciones ('groups' para Grupos y Pedidos, 'menu' para el Menú)
  const [mobilePane, setMobilePane] = useState<'groups' | 'menu'>('groups');

  // Notificación de pedido listo
  const [readyAlert, setReadyAlert] = useState<string | null>(null); // stayId del grupo con pedido listo
  const prevReadyOrdersRef = useRef<Set<string>>(new Set()); // orderId de los ya listos
  const dataVersionRef = useRef(0);

  // ───────────────────────────────────────────────────────────────────────────
  // CARGA DE DATOS
  // ───────────────────────────────────────────────────────────────────────────

  const handleSelectGroup = async (group: ActiveGroupData) => {
    setSelectedGroup(group);

    if (group.order) {
      setCurrentOrder(group.order);
      return;
    }

    // Crear / obtener el batch PENDIENTE actual
    try {
      setOrderLoading(true);
      const order = await apiFetch<OrderData>(`/orders/stay/${group.id}`, { method: 'POST' });
      dataVersionRef.current += 1;
      setCurrentOrder(order);
      setSelectedGroup({ ...group, order });
      setGroups((prev) =>
        prev.map((g) => (g.id === group.id ? { ...g, order } : g)),
      );
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al abrir pedido') });
    } finally {
      setOrderLoading(false);
    }
  };

  const loadData = async (silent = false) => {
    const versionAtStart = dataVersionRef.current;
    try {
      if (!silent) setIsLoading(true);
      const [groupsData, menuData] = await Promise.all([
        apiFetch<ActiveGroupData[]>('/orders/active-groups'),
        apiFetch<MenuItemData[]>('/orders/menu'),
      ]);
      // Un refresco iniciado antes de guardar un ítem no debe restaurar el
      // borrador antiguo cuando su respuesta llega después.
      if (versionAtStart !== dataVersionRef.current) return;
      setGroups(groupsData);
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
        if (alertGroup) setReadyAlert(alertGroup.clientName || alertGroup.id);
      }
      prevReadyOrdersRef.current = nowReadyIds;

      // Actualizar selectedGroup si sigue activo
      if (selectedGroup) {
        const refreshed = groupsData.find((g) => g.id === selectedGroup.id);
        if (refreshed) {
          setSelectedGroup(refreshed);
          if (refreshed.order) setCurrentOrder(refreshed.order);
          else setCurrentOrder(null);
        }
      } else if (typeof window !== 'undefined') {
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
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al cargar datos') });
    } finally {
      setIsLoading(false);
    }
  };

  // El refresco se controla manualmente: `loadData` usa el estado actual del
  // grupo seleccionado y no debe recrearse en cada render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadData(); }, []);

  // Auto-refresh cada 10 segundos para ver cambios del cocinero
  useEffect(() => {
    const interval = setInterval(() => loadData(true), 10000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGroup?.id]);

  // Auto-limpiar alerta de pedido listo tras 8 segundos
  useEffect(() => {
    if (readyAlert) {
      const t = setTimeout(() => setReadyAlert(null), 8000);
      return () => clearTimeout(t);
    }
  }, [readyAlert]);

  // Auto-cambiar a tab "adicionales" cuando se selecciona una venta externa
  useEffect(() => {
    if (selectedGroup?.notes?.includes('VENTA_EXTERNA') || selectedGroup?.requestedHours === 0) {
      setMenuTab('adicionales');
    }
  }, [selectedGroup?.id]);

  // ───────────────────────────────────────────────────────────────────────────
  // SELECCIÓN Y DESPLIEGUE DE GRUPO → ABRIR PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  // Alternar / desplegar grupo (acordeón)
  const handleToggleGroup = async (group: ActiveGroupData) => {
    if (selectedGroup?.id === group.id) {
      setSelectedGroup(null);
      setCurrentOrder(null);
      return;
    }
    handleSelectGroup(group);
  };

  // ───────────────────────────────────────────────────────────────────────────
  // AGREGAR ÍTEM AL PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  const handleAddItem = async (menuItem: MenuItemData, isComplimentary = false) => {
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
        setOrderLoading(true);
        targetOrder = await apiFetch<OrderData>(`/orders/stay/${selectedGroup.id}`, { method: 'POST' });
        dataVersionRef.current += 1;
        setCurrentOrder(targetOrder);
        setSelectedGroup({ ...selectedGroup, order: targetOrder });
        setGroups((prev) =>
          prev.map((g) => (g.id === selectedGroup.id ? { ...g, order: targetOrder } : g)),
        );
      } catch (err) {
        setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al preparar pedido del grupo') });
        setOrderLoading(false);
        return;
      } finally {
        setOrderLoading(false);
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
        }),
      });
      dataVersionRef.current += 1;
      setCurrentOrder(updated);
      // Actualizar en la lista de grupos
      setGroups((prev) =>
        prev.map((g) => (g.id === selectedGroup?.id ? { ...g, order: updated } : g)),
      );

      // En móvil, al completar el cupo de cortesías se muestra de inmediato el
      // pedido del grupo. Así el usuario puede revisarlo o enviarlo a cocina sin
      // tener que buscar y presionar manualmente «Ver pedido».
      if (isComplimentary && typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
        const complimentaryFromOtherOrders = (selectedGroup.orders || [])
          .filter((order) => order.id !== updated.id)
          .flatMap((order) => order.items)
          .filter((item) => item.isComplimentary)
          .reduce((total, item) => total + item.quantity, 0);
        const complimentaryInUpdatedOrder = updated.items
          .filter((item) => item.isComplimentary)
          .reduce((total, item) => total + item.quantity, 0);

        if (complimentaryFromOtherOrders + complimentaryInUpdatedOrder >= selectedGroup.peopleCount) {
          setMobilePane('groups');
        }
      }
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al agregar ítem') });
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
      dataVersionRef.current += 1;
      setCurrentOrder(updated);
      setGroups((prev) =>
        prev.map((g) => (g.id === selectedGroup?.id ? { ...g, order: updated } : g)),
      );
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al eliminar ítem') });
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // EDITAR ÍTEM (cantidad / notas)
  // ───────────────────────────────────────────────────────────────────────────

  const handleOpenEdit = (item: OrderItemData) => {
    setEditingItem(item);
    setEditForm({
      quantity: item.quantity,
      upsizeQuantity: item.upsizeQuantity || 0,
      notes: item.notes || '',
    });
  };

  const handleSaveEdit = async () => {
    if (!currentOrder || !editingItem) return;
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
      dataVersionRef.current += 1;
      setCurrentOrder(updated);
      setGroups((prev) =>
        prev.map((g) => (g.id === selectedGroup?.id ? { ...g, order: updated } : g)),
      );
      setEditingItem(null);
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al actualizar ítem') });
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // ENVIAR A COCINA
  // ───────────────────────────────────────────────────────────────────────────

  const handleSendToKitchen = async () => {
    if (!currentOrder || isSending || addingItemId !== null) return;
    setIsSending(true);
    try {
      const updated = await apiFetch<OrderData>(`/orders/${currentOrder.id}/send-to-kitchen`, {
        method: 'POST',
      });
      dataVersionRef.current += 1;
      // El backend crea automáticamente un nuevo batch vacío tras enviar.
      // Limpiamos el currentOrder para que el mesero pueda abrir el nuevo batch.
      setCurrentOrder(null);
      setGroups((prev) =>
        prev.map((g) => (g.id === selectedGroup?.id ? { ...g, order: null } : g)),
      );
      setFeedback({ type: 'success', message: `¡Pedido #${updated.batchNumber} enviado a cocina!` });
      // Recargar grupos para obtener el nuevo batch PENDIENTE
      setTimeout(() => loadData(), 800);
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al enviar a cocina') });
    } finally {
      setIsSending(false);
    }
  };

  const handleStartStay = async () => {
    if (!selectedGroup || selectedGroup.status !== 'PENDIENTE' || isStartingStay) return;
    try {
      setIsStartingStay(true);
      const result = await apiFetch<{ sentOrder: { itemCount: number; batchNumber: number } | null }>(`/stays/${selectedGroup.id}/start`, { method: 'POST' });
      setFeedback({
        type: 'success',
        message: result.sentOrder
          ? `Estadía iniciada y pedido #${result.sentOrder.batchNumber} enviado a cocina (${result.sentOrder.itemCount} ítems).`
          : 'Estadía iniciada. El tiempo ya está corriendo.',
      });
      await loadData(true);
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'No se pudo iniciar la estadía') });
    } finally {
      setIsStartingStay(false);
    }
  };

  const handleCancelPendingRegistration = async () => {
    if (!selectedGroup || selectedGroup.status !== 'PENDIENTE' || isCancellingRegistration) return;
    try {
      setIsCancellingRegistration(true);
      await apiFetch(`/stays/${selectedGroup.id}/registration`, { method: 'DELETE' });
      setSelectedGroup(null);
      setCurrentOrder(null);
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

  // ───────────────────────────────────────────────────────────────────────────
  // MENÚ FILTRADO
  // ───────────────────────────────────────────────────────────────────────────

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      if (!item.isComplimentary) return false; // Solo cortesía
      if (menuCategory !== 'ALL' && item.category !== menuCategory) return false;
      if (menuSearch.trim()) {
        const q = menuSearch.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menuItems, menuSearch, menuCategory]);

  // Adicionales filtrados por búsqueda
  const filteredAdicionales = useMemo(() => {
    return menuItems.filter((item) => {
      if (item.isComplimentary) return false; // Solo adicionales
      if (adicionalesSearch.trim()) {
        const q = adicionalesSearch.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menuItems, adicionalesSearch]);

  // Adicionales agrupados por categoría
  const adicionalesGrouped = useMemo(() => {
    const byCat: Record<string, MenuItemData[]> = {};
    for (const item of filteredAdicionales) {
      if (!byCat[item.category]) byCat[item.category] = [];
      byCat[item.category].push(item);
    }
    return byCat;
  }, [filteredAdicionales]);

  // Agrupado por categoría → subcategoría
  const menuGrouped = useMemo(() => {
    const byCategory: Record<string, Record<string, MenuItemData[]>> = {};
    for (const item of filteredMenu) {
      if (!byCategory[item.category]) byCategory[item.category] = {};
      const sub = item.subcategory || 'OTROS';
      if (!byCategory[item.category][sub]) byCategory[item.category][sub] = [];
      byCategory[item.category][sub].push(item);
    }
    return byCategory;
  }, [filteredMenu]);

  // Contadores del pedido actual en construcción
  const orderStats = useMemo(() => {
    if (!currentOrder) return { total: 0, complimentary: 0, pending: 0 };
    const total = currentOrder.items.reduce((s, i) => s + i.quantity, 0);
    const complimentary = currentOrder.items
      .filter((i) => i.isComplimentary)
      .reduce((s, i) => s + i.quantity, 0);
    const pending = currentOrder.items.filter((i) => i.status === 'PENDIENTE').length;
    return { total, complimentary, pending };
  }, [currentOrder]);

  // Total de cortesías YA PEDIDAS en todos los pedidos enviados + las que están en el pedido actual
  const totalComplimentaryRequested = useMemo(() => {
    if (!selectedGroup) return 0;
    // Cortesías en todos los pedidos ya registrados del grupo
    const fromAllOrders = (selectedGroup.orders || [])
      .flatMap((o) => o.id === currentOrder?.id ? currentOrder.items : o.items)
      .filter((i) => i.isComplimentary)
      .reduce((sum, i) => sum + i.quantity, 0);

    // Si currentOrder tiene ítems que aún no están reflejados en selectedGroup.orders
    const isCurrentInOrders = (selectedGroup.orders || []).some((o) => o.id === currentOrder?.id);
    const fromCurrentExtra = !isCurrentInOrders && currentOrder
      ? currentOrder.items.filter((i) => i.isComplimentary).reduce((sum, i) => sum + i.quantity, 0)
      : 0;

    return fromAllOrders + fromCurrentExtra;
  }, [selectedGroup, currentOrder]);

  const maxComplimentary = selectedGroup?.peopleCount ?? 0;
  const complimentaryLeft = Math.max(0, maxComplimentary - totalComplimentaryRequested);

  const filteredGroups = useMemo(() => {
    if (!groupSearch.trim()) return groups;
    const q = groupSearch.toLowerCase();
    return groups.filter(
      (g) =>
        g.clientName.toLowerCase().includes(q) ||
        g.attendedBy.username.toLowerCase().includes(q),
    );
  }, [groups, groupSearch]);

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────

  const navBtn = (active: boolean) =>
    `flex-1 rounded-xl py-2 text-[11px] font-black transition ${active ? 'bg-[#086CA2] text-white shadow-sm' : 'bg-white/5 text-slate-400 hover:bg-white/10'
    }`;

  // Venta externa: identificar el grupo seleccionado si es una venta sin sala
  const selectedGroupIsExternalSale = Boolean(
    selectedGroup?.notes?.includes('VENTA_EXTERNA') ||
    selectedGroup?.requestedHours === 0
  );

  return (
    <div className="flex h-full flex-col gap-1 overflow-hidden lg:flex-row lg:gap-0">

      {/* Navegación por paneles (solo móvil/tableta: 2 secciones) */}
      <div className="flex shrink-0 gap-1.5 rounded-2xl border border-white/8 bg-white/4 p-1.5 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('groups')}
          className={navBtn(mobilePane === 'groups')}
        >
          Grupos y Pedidos {selectedGroup ? `(${selectedGroup.clientName})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('menu')}
          className={navBtn(mobilePane === 'menu')}
        >
          Menú de Bebidas
        </button>
      </div>

      {/* ====================================================== */}
      {/* PANEL IZQUIERDO: MENÚ DE BEBIDAS (50% en desktop)      */}
      {/* ====================================================== */}
      <div
        className={`${mobilePane === 'menu' ? 'flex' : 'hidden'
          } lg:flex flex-col w-full lg:w-1/2 border-r border-slate-700/40 bg-[#0f172a] min-h-0 overflow-hidden`}
      >
        {/* Encabezado del Menú */}
        <div className="px-4 pt-2 pb-3 border-b border-slate-700/30 sm:px-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="flex items-center gap-2 text-base font-black text-white">
              <ClipboardList className="h-4 w-4 text-[#5ec3f5]" /> Menú
            </h3>
          </div>

          {/* TABS: Cortesía / Adicionales – se oculta Cortesía para ventas externas */}
          <div className="flex gap-1 mb-3 bg-white/5 p-1 rounded-2xl border border-white/8">
            {!selectedGroupIsExternalSale && (
              <button
                type="button"
                onClick={() => setMenuTab('cortesia')}
                className={`flex-1 rounded-xl py-2 text-xs font-black transition flex items-center justify-center gap-1.5 ${menuTab === 'cortesia'
                  ? 'bg-gradient-to-r from-[#C659A2] to-[#a44190] text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                <Coffee className="h-3.5 w-3.5" /> Cortesía
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuTab('adicionales')}
              className={`flex-1 rounded-xl py-2 text-xs font-black transition flex items-center justify-center gap-1.5 ${menuTab === 'adicionales'
                ? 'bg-gradient-to-r from-[#086CA2] to-[#0654a0] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
                }`}
            >
              <Receipt className="h-3.5 w-3.5" /> Adicionales{selectedGroupIsExternalSale ? ' (Venta Externa)' : ''}
            </button>
          </div>

          {/* Banner de grupo activo */}
          {selectedGroup ? (
            <div className={`mb-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs border ${selectedGroupIsExternalSale
              ? 'bg-gradient-to-r from-emerald-600/20 to-teal-600/20 border-emerald-500/40'
              : 'bg-gradient-to-r from-[#086CA2]/25 to-[#C659A2]/25 border-[#086CA2]/40'
              }`}>
              <div className="min-w-0">
                <p className="font-black text-white truncate">
                  {selectedGroupIsExternalSale
                    ? <>🛍️ Venta Externa · <span className="text-emerald-400">{formatStrict24h(selectedGroup.startTime)}</span> · <span className="text-slate-300">Solo productos</span></>
                    : <>Agregando a: <span className="text-[#5ec3f5]">{formatStrict24h(selectedGroup.startTime)}</span> ({selectedGroup.peopleCount} pers.)</>
                  }
                </p>
                {menuTab === 'cortesia' && (complimentaryLeft > 0 ? (
                  <p className="text-[11px] text-amber-300 font-bold mt-0.5">
                    Tienes {complimentaryLeft} de {maxComplimentary} cortesía(s) por pedir
                  </p>
                ) : (
                  <p className="text-[11px] text-emerald-400 font-semibold mt-0.5 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 inline" />
                    <span>Todas las cortesías pedidas ({maxComplimentary}/{maxComplimentary})</span>
                  </p>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMobilePane('groups')}
                className="lg:hidden shrink-0 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white transition"
              >
                Ver Pedido →
              </button>
            </div>

          ) : (
            <div className="mb-3 rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-xs text-amber-300 font-semibold flex items-center justify-between">
              <span>Selecciona o despliega un grupo a la derecha para cargar bebidas a su orden.</span>
              <button
                type="button"
                onClick={() => setMobilePane('groups')}
                className="lg:hidden shrink-0 rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white ml-2"
              >
                Ver Grupos →
              </button>
            </div>
          )}

          {/* Buscador — Cortesía */}
          {menuTab === 'cortesia' && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-2xl px-3 py-2 flex-1">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <input
                  type="text"
                  placeholder="Buscar bebida de cortesía..."
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-200 placeholder-slate-500 focus:outline-none w-full"
                />
                {menuSearch && (
                  <button
                    type="button"
                    onClick={() => setMenuSearch('')}
                    className="shrink-0 rounded-lg p-1 text-slate-500 transition hover:bg-white/5 hover:text-slate-300"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {(['ALL', 'BEBIDA_FRIA', 'BEBIDA_CALIENTE'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setMenuCategory(cat)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${menuCategory === cat
                      ? 'bg-[#086CA2] text-white shadow-sm'
                      : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                      }`}
                  >
                    {cat === 'ALL' ? (
                      'Todas'
                    ) : cat === 'BEBIDA_FRIA' ? (
                      <>
                        <Snowflake className="h-3.5 w-3.5" /> Frías
                      </>
                    ) : (
                      <>
                        <Coffee className="h-3.5 w-3.5" /> Calientes
                      </>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Buscador — Adicionales */}
          {menuTab === 'adicionales' && (
            <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-2xl px-3 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <input
                type="text"
                placeholder="Buscar en adicionales..."
                value={adicionalesSearch}
                onChange={(e) => setAdicionalesSearch(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-200 placeholder-slate-500 focus:outline-none w-full"
              />
              {adicionalesSearch && (
                <button
                  type="button"
                  onClick={() => setAdicionalesSearch('')}
                  className="shrink-0 rounded-lg p-1 text-slate-500 transition hover:bg-white/5 hover:text-slate-300"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Catálogo de Ítems del Menú */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 sm:px-6">

          {/* ── TAB: CORTESÍA ── */}
          {menuTab === 'cortesia' && (
            <>
              {Object.entries(menuGrouped)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([category, subcats]) => (
                  <div key={category}>
                    <h4 className="mb-2.5 flex items-center gap-2 text-sm font-black text-white">
                      {(() => {
                        const CategoryIcon = CATEGORY_ICONS[category] ?? GlassWater;
                        return <CategoryIcon className="h-4 w-4 text-[#5ec3f5]" />;
                      })()}
                      <span>{CATEGORY_LABELS[category] || category}</span>
                    </h4>

                    {Object.entries(subcats)
                      .sort(([a], [b]) => (SUBCATEGORY_ORDER[a] ?? 99) - (SUBCATEGORY_ORDER[b] ?? 99))
                      .map(([subcat, items]) => (
                        <div key={subcat} className="mb-4">
                          <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-slate-400">
                            {(() => {
                              const SubIcon = SUBCATEGORY_ICONS[subcat] ?? GlassWater;
                              return <SubIcon className="h-3.5 w-3.5" />;
                            })()}
                            {SUBCATEGORY_LABELS[subcat] || subcat}
                          </p>

                          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-2">
                            {items.map((item) => {
                              const isAdding = addingItemId === item.id;
                              const countInOrder = currentOrder?.items
                                .filter((oi) => oi.menuItemId === item.id)
                                .reduce((s, oi) => s + oi.quantity, 0) ?? 0;

                              return (
                                <div
                                  key={item.id}
                                  className="flex flex-col justify-between rounded-2xl border border-white/8 bg-white/4 overflow-hidden hover:border-white/15 hover:bg-white/7 transition group shadow-sm"
                                >
                                  {/* Imagen si existe */}
                                  {item.imageUrl && (
                                    <div className="relative w-full aspect-[16/9] bg-[#0b1220] overflow-hidden">
                                      {/* Las URL de imagen vienen de la base de datos: no se pueden
                                          predeclarar en next.config, por eso se usa <img>. */}
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={item.imageUrl}
                                        alt={item.name}
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                        loading="lazy"
                                        onError={(e) => {
                                          (e.target as HTMLElement).style.display = 'none';
                                        }}
                                      />
                                      {countInOrder > 0 && (
                                        <span className="absolute top-1.5 right-1.5 text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#C659A2] text-white shadow">
                                          ×{countInOrder}
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  <div className="p-2.5 flex flex-col flex-1 justify-between gap-2">
                                    <div>
                                      <div className="flex items-start justify-between gap-1">
                                        <p className="text-xs font-black text-white leading-snug line-clamp-2" title={item.name}>
                                          {item.name}
                                        </p>
                                        {!item.imageUrl && countInOrder > 0 && (
                                          <span className="shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#C659A2]/30 text-[#e87fd0] border border-[#C659A2]/40">
                                            ×{countInOrder}
                                          </span>
                                        )}
                                      </div>
                                      {item.description && (
                                        <p className="text-[10px] text-slate-400 mt-0.5 leading-snug line-clamp-2" title={item.description}>
                                          {item.description}
                                        </p>
                                      )}
                                    </div>

                                    {/* Botón de cortesía */}
                                    <button
                                      type="button"
                                      onClick={() => handleAddItem(item, true)}
                                      disabled={isAdding || (!!selectedGroup && complimentaryLeft === 0)}
                                      className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed ${selectedGroup && complimentaryLeft === 0
                                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 opacity-60'
                                        : 'border-[#C659A2]/30 bg-[#C659A2]/20 text-[#e87fd0] hover:bg-[#C659A2]/35'
                                        }`}
                                      title={
                                        !selectedGroup
                                          ? 'Selecciona un grupo primero'
                                          : complimentaryLeft === 0
                                            ? 'Todas las cortesías ya fueron pedidas'
                                            : `Agregar como cortesía (${complimentaryLeft} disponibles)`
                                      }
                                    >
                                      {selectedGroup && complimentaryLeft === 0 ? (
                                        <>
                                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                          <span>Cortesía Pedida</span>
                                        </>
                                      ) : (
                                        <>
                                          <Coffee className="h-3.5 w-3.5" />
                                          <span>
                                            Agregar Cortesía{selectedGroup ? ` (${complimentaryLeft})` : ''}
                                          </span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </div>
                ))}

              {filteredMenu.length === 0 && (
                <div className="text-center py-12 text-xs text-slate-500">
                  No se encontraron bebidas de cortesía con ese filtro.
                </div>
              )}
            </>
          )}

          {/* ── TAB: ADICIONALES ── */}
          {menuTab === 'adicionales' && (
            <>
              {Object.entries(adicionalesGrouped)
                .sort(([a], [b]) => {
                  const ORDER: Record<string, number> = {
                    COCTEL_SIN_ALCOHOL: 1, FRAPPE: 2, LICUADO: 3,
                    BEBIDA_CALIENTE_ADICIONAL: 4, BEBIDA_EMBOTELLADA: 5,
                    SANDWICH: 6, COMIDA_RAPIDA: 7, SNACK: 8, SNACK_LIQUIDO: 9,
                  };
                  return (ORDER[a] ?? 99) - (ORDER[b] ?? 99);
                })
                .map(([category, items]) => (
                  <div key={category}>
                    <h4 className="mb-3 flex items-center gap-2 text-sm font-black text-white border-b border-white/8 pb-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#5ec3f5]" />
                      {CATEGORY_LABELS[category] || category}
                      <span className="ml-auto text-[11px] font-semibold text-slate-500">{items.length} ítem{items.length !== 1 ? 's' : ''}</span>
                    </h4>

                    <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 gap-3 mb-6">
                      {items.map((item) => {
                        const isAdding = addingItemId === item.id;
                        const countInOrder = currentOrder?.items
                          .filter((oi) => oi.menuItemId === item.id)
                          .reduce((s, oi) => s + oi.quantity, 0) ?? 0;

                        return (
                          <div
                            key={item.id}
                            className="flex flex-col rounded-2xl border border-white/10 bg-white/4 overflow-hidden hover:border-white/20 hover:bg-white/7 transition shadow-sm group"
                          >
                            {/* Imagen del producto */}
                            <div className="relative w-full aspect-[4/3] bg-[#0b1220] overflow-hidden">
                              {item.imageUrl ? (
                                // URL dinámica desde la base de datos; se mantiene <img> a propósito.
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                  loading="lazy"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).style.display = 'none';
                                    (e.target as HTMLImageElement).parentElement!.classList.add('flex', 'items-center', 'justify-center');
                                  }}
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-slate-600">
                                  <GlassWater className="h-10 w-10 opacity-40" />
                                </div>
                              )}
                              {/* Badge de cantidad en el pedido */}
                              {countInOrder > 0 && (
                                <span className="absolute top-2 right-2 text-[11px] font-black px-2 py-0.5 rounded-full bg-[#086CA2] text-white shadow-lg">
                                  ×{countInOrder}
                                </span>
                              )}
                            </div>

                            {/* Info del producto */}
                            <div className="flex flex-col flex-1 p-3 gap-2">
                              <div className="flex-1">
                                <p className="text-xs font-black text-white leading-snug line-clamp-2" title={item.name}>
                                  {item.name}
                                </p>
                                {item.description && (
                                  <p className="text-[10px] text-slate-400 mt-0.5 leading-snug line-clamp-2">
                                    {item.description}
                                  </p>
                                )}
                              </div>

                              {/* Precio + botón agregar */}
                              <div className="flex items-center justify-between gap-2 mt-auto pt-2 border-t border-white/5">
                                <span className="text-sm font-black text-[#5ec3f5]">
                                  Bs. {typeof item.price === 'number' ? item.price.toFixed(2) : (item.price ?? '—')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAddItem(item, false)}
                                  disabled={isAdding}
                                  className="flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#086CA2] to-[#0a5d9b] px-3 py-1.5 text-xs font-black text-white shadow transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
                                  title={!selectedGroup ? 'Selecciona un grupo primero' : 'Agregar al pedido'}
                                >
                                  {isAdding ? (
                                    <span className="animate-spin">↻</span>
                                  ) : (
                                    <Plus className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}

              {filteredAdicionales.length === 0 && (
                <div className="text-center py-12 space-y-2">
                  <GlassWater className="mx-auto h-8 w-8 text-slate-600" />
                  <p className="text-xs text-slate-400 font-bold">
                    {adicionalesSearch ? 'Sin resultados para esa búsqueda.' : 'No hay adicionales disponibles.'}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ====================================================== */}
      {/* PANEL DERECHO: GRUPOS Y PEDIDOS (50% en desktop)       */}
      {/* ====================================================== */}
      <div
        className={`${mobilePane === 'groups' ? 'flex' : 'hidden'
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
              onClick={() => loadData()}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
              title="Actualizar grupos"
              aria-label="Actualizar grupos"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {groups.length} grupo{groups.length !== 1 ? 's' : ''} activo{groups.length !== 1 ? 's' : ''}
          </p>
        </div>

        {/* Alerta flotante cuando el chef preparó pedidos */}
        {readyAlert && (
          <div className="mx-4 mt-3 flex items-center justify-between rounded-2xl border border-emerald-500/60 bg-gradient-to-r from-emerald-950/90 to-teal-950/90 p-3 text-xs font-bold text-emerald-200 shadow-[0_0_25px_rgba(16,185,129,0.35)] animate-pulse">
            <div className="flex items-center gap-2.5">
              <Bell className="h-5 w-5 text-emerald-400 animate-bounce shrink-0" />
              <div>
                <p className="text-xs font-black text-white">¡NUEVO PEDIDO PREPARADO!</p>
                <p className="text-[11px] text-emerald-300">
                  El chef terminó un pedido para <span className="font-black underline">{readyAlert}</span>. ¡Listo para entregar!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReadyAlert(null)}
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
              value={groupSearch}
              onChange={(e) => setGroupSearch(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-200 placeholder-slate-500 focus:outline-none w-full"
            />
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mx-4 mb-2 flex items-center justify-between px-3 py-2 rounded-2xl text-xs font-bold ${feedback.type === 'success'
              ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/40'
              : 'bg-rose-900/60 text-rose-300 border border-rose-700/40'
              }`}
          >
            <span className="truncate">{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-2 shrink-0 rounded-lg p-1 transition hover:bg-black/20"
              aria-label="Cerrar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Lista de Grupos y sus Pedidos */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {isLoading && groups.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-500">Cargando grupos...</div>
          ) : filteredGroups.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <Users className="mx-auto h-8 w-8 text-slate-600" />
              <p className="text-xs text-slate-400 font-bold">No hay grupos activos</p>
              <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                Los grupos se registran desde el módulo de Estadías y Tiempo.
              </p>
            </div>
          ) : (
            filteredGroups.map((group) => {
              const isExpanded = selectedGroup?.id === group.id;

              // ── Caso 1: GRUPO DESPLEGADO CON SU COMANDA / PEDIDO ──
              if (isExpanded) {
                const isAwaitingFirstStart = group.status === 'PENDIENTE';
                const isExternalSale = Boolean(
                  group.notes?.includes('VENTA_EXTERNA') ||
                  group.requestedHours === 0
                );
                // Todos los batches enviados (ya con sentAt) del grupo actual
                const sentBatches = (selectedGroup?.orders || [])
                  .filter((o) => o.sentAt)
                  .sort((a, b) => a.batchNumber - b.batchNumber);

                // Batches con ítems LISTO (para el botón de entregar)
                const readyBatches = sentBatches.filter((order) =>
                  order.items.some((item) => getItemFulfillment(item).readyToDeliver > 0),
                );
                const hasReadyItems = readyBatches.length > 0;

                // Batches entregados (colapsables)
                const deliveredBatches = sentBatches.filter((o) => o.status === 'ENTREGADO');
                const activeBatches = sentBatches.filter((o) => o.status !== 'ENTREGADO');
                const deliveredProducts = Array.from(
                  deliveredBatches.flatMap((batch) => batch.items)
                    .filter((item) => item.status === 'ENTREGADO')
                    .reduce((acc, item) => {
                      const key = String(item.menuItemId);
                      const current = acc.get(key) || { name: item.menuItem.name, quantity: 0 };
                      current.quantity += item.quantity;
                      acc.set(key, current);
                      return acc;
                    }, new Map<string, { name: string; quantity: number }>()),
                );

                return (
                  <div
                    key={group.id}
                    className="w-full rounded-2xl border-2 border-[#086CA2]/80 bg-gradient-to-b from-[#111e38] to-[#0c162c] shadow-2xl overflow-hidden transition"
                  >
                    {/* Cabecera del grupo desplegado */}
                    <div className="p-3.5 border-b border-slate-700/50 flex items-center justify-between gap-2 bg-white/5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {isExternalSale
                            ? <ShoppingBag className="h-5 w-5 text-emerald-400 shrink-0" />
                            : isAwaitingFirstStart
                              ? <Receipt className="h-5 w-5 text-amber-300 shrink-0" />
                              : <Clock3 className="h-5 w-5 text-[#38bdf8] shrink-0" />
                          }
                          <h3 className="text-2xl font-black text-white tracking-tight">
                            {isExternalSale
                              ? formatStrict24h(group.startTime, group.clientName)
                              : isAwaitingFirstStart
                                ? 'Pedido previo'
                                : formatStrict24h(group.startTime, group.clientName)
                            }
                          </h3>
                          {isExternalSale ? (
                            <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              🛍️ Venta Externa
                            </span>
                          ) : (
                            <span className="text-xs text-slate-300 font-semibold inline-flex items-center gap-1 bg-white/10 px-2.5 py-0.5 rounded-full">
                              <Users className="h-3 w-3" /> {group.peopleCount} pers.
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleGroup(group)}
                        className="flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:text-white transition shrink-0"
                        title="Contraer pedido"
                      >
                        <span>Contraer</span>
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* ── Alerta PEDIDO LISTO ── */}
                    {hasReadyItems && (
                      <div className="mx-3.5 mt-3.5 flex items-center justify-between rounded-2xl border border-emerald-500/50 bg-emerald-500/15 p-3 text-xs font-bold text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.2)] animate-pulse">
                        <div className="flex items-center gap-2">
                          <Bell className="h-5 w-5 text-emerald-400 animate-bounce shrink-0" />
                          <div>
                            <p className="text-sm font-black text-white">¡PEDIDO LISTO EN COCINA!</p>
                            <p className="text-[11px] text-emerald-300">
                              {readyBatches.length} pedido(s) preparado(s). Recoge y entrega a la mesa.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Contenido */}
                    <div className="p-3.5 space-y-3">
                      {/* Badge de cortesías */}
                      {complimentaryLeft > 0 ? (
                        <div className="flex items-center gap-2 bg-amber-500/15 border border-amber-500/30 rounded-xl px-3 py-2">
                          <Coffee className="h-4 w-4 text-amber-400 shrink-0" />
                          <div>
                            <p className="text-xs font-black text-amber-300">
                              {complimentaryLeft} bebida{complimentaryLeft !== 1 ? 's' : ''} de cortesía pendiente{complimentaryLeft !== 1 ? 's' : ''} por pedir
                            </p>
                            <p className="text-[10px] text-amber-500 font-semibold">
                              {totalComplimentaryRequested} de {maxComplimentary} pedidas
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-1.5">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          <p className="text-xs font-black text-emerald-300">
                            Todas las cortesías pedidas ({maxComplimentary}/{maxComplimentary})
                          </p>
                        </div>
                      )}

                      {/* ── PEDIDOS ACTIVOS (EN_PREPARACION / LISTO) ── */}
                      {activeBatches.map((batch) => {
                        const batchTotals = batch.items.reduce(
                          (totals, item) => {
                            const fulfillment = getItemFulfillment(item);
                            return {
                              total: totals.total + fulfillment.total,
                              prepared: totals.prepared + fulfillment.prepared,
                              delivered: totals.delivered + fulfillment.delivered,
                              readyToDeliver: totals.readyToDeliver + fulfillment.readyToDeliver,
                            };
                          },
                          { total: 0, prepared: 0, delivered: 0, readyToDeliver: 0 },
                        );
                        const unitsStillCooking = batchTotals.total - batchTotals.prepared;
                        const isFullyReady = batchTotals.prepared === batchTotals.total && batchTotals.delivered < batchTotals.total;
                        const isPartiallyReady = batchTotals.readyToDeliver > 0 && unitsStillCooking > 0;
                        return (
                          <div
                            key={batch.id}
                            className={`rounded-xl border p-3 space-y-2 ${isFullyReady
                              ? 'border-emerald-500/40 bg-emerald-500/8'
                              : isPartiallyReady
                                ? 'border-amber-500/35 bg-amber-500/5'
                                : 'border-sky-500/25 bg-sky-500/5'
                              }`}
                          >
                            {/* Header del pedido */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${isFullyReady
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : isPartiallyReady
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                    : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                                  }`}>
                                  Pedido #{batch.batchNumber}
                                </span>
                                <div className="text-[10px] font-bold">
                                  {isFullyReady ? (
                                    <span className="text-emerald-300 flex items-center gap-1">
                                      ¡Todo preparado !
                                    </span>
                                  ) : isPartiallyReady ? (
                                    <span className="text-amber-300 flex items-center gap-1.5 flex-wrap">
                                      <span className="text-sky-300">{unitsStillCooking} en preparación</span>
                                    </span>
                                  ) : (
                                    <span className="text-sky-400 flex items-center gap-1">
                                      <ChefHat className="h-3 w-3" />({unitsStillCooking} en preparación)
                                    </span>
                                  )}
                                </div>
                              </div>
                              {/* Botón entregar preparados de este pedido */}
                              {batchTotals.readyToDeliver > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeliverAllPreparedUnits(batch)}
                                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3 py-1.5 text-[11px] font-black text-white shadow transition hover:brightness-110 active:scale-95"
                                  title="Entregar únicamente los ítems preparados a la mesa"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>{isFullyReady ? 'Entregar' : `Entregar (${batchTotals.readyToDeliver})`}</span>
                                </button>
                              )}
                            </div>

                            {/* Ítems del pedido (compactos) */}
                            <div className="space-y-1">
                              {batch.items.filter((i) => i.isComplimentary).length > 0 && (
                                <div>
                                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-pink-400 mb-1 flex items-center gap-1">
                                    <Coffee className="h-2.5 w-2.5" /> Cortesías
                                  </p>
                                  {batch.items.filter((i) => i.isComplimentary).map((item) => (
                                    <BatchItemRow
                                      key={item.id}
                                      item={item}
                                    />
                                  ))}
                                </div>
                              )}
                              {batch.items.filter((i) => !i.isComplimentary).length > 0 && (
                                <div>
                                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-sky-400 mb-1 flex items-center gap-1 mt-1.5">
                                    <ClipboardList className="h-2.5 w-2.5" /> Adicionales
                                  </p>
                                  {batch.items.filter((i) => !i.isComplimentary).map((item) => (
                                    <BatchItemRow
                                      key={item.id}
                                      item={item}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {/* ── PEDIDOS ENTREGADOS (colapsados) ── */}
                      {deliveredBatches.length > 0 && (
                        <details className="group">
                          <summary className="cursor-pointer list-none flex items-center gap-2 text-[11px] font-bold text-slate-500 hover:text-slate-300 transition py-1">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            {deliveredBatches.length} pedido{deliveredBatches.length !== 1 ? 's' : ''} entregado{deliveredBatches.length !== 1 ? 's' : ''}
                            <span className="ml-auto text-[9px] text-slate-600 group-open:hidden">▼ ver</span>
                            <span className="ml-auto text-[9px] text-slate-600 hidden group-open:inline">▲ ocultar</span>
                          </summary>
                          <div className="mt-1 space-y-1.5 pl-2">
                            {deliveredProducts.length > 0 && (
                              <div className="rounded-lg border border-emerald-500/15 bg-emerald-500/5 px-3 py-2 text-[10px]">
                                <p className="mb-1 font-black uppercase tracking-wide text-emerald-400">Productos entregados</p>
                                {deliveredProducts.map(([, item]) => (
                                  <div key={item.name} className="flex justify-between text-slate-300"><span>{item.name}</span><span className="font-black text-emerald-300">×{item.quantity}</span></div>
                                ))}
                              </div>
                            )}

                          </div>
                        </details>
                      )}

                      {/* ── PEDIDO ACTUAL (PENDIENTE / en construcción) ── */}
                      <div className="pt-1 border-t border-slate-700/30">
                        <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 mb-2">
                          Nuevo pedido
                        </p>

                        {/* Estado del pedido actual */}
                        {currentOrder && currentOrder.items.length > 0 && (
                          <div className="flex items-center justify-between text-xs mb-2">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${STATUS_BADGE[currentOrder.status]?.cls || ''}`}>
                              {currentOrder.sentAt ? (STATUS_BADGE[currentOrder.status]?.label || currentOrder.status) : 'Por confirmar'}
                            </span>
                            <span className="text-[11px] text-slate-400 font-semibold">
                              Comanda por: @{currentOrder.user.username}
                            </span>
                          </div>
                        )}

                        {/* Lista de ítems */}
                        {orderLoading ? (
                          <div className="text-center py-6 text-xs text-slate-400">Cargando pedido...</div>
                        ) : !currentOrder || currentOrder.items.length === 0 ? (
                          <div className="text-center py-6 space-y-2 rounded-xl bg-white/3 border border-white/5 p-4">
                            <GlassWater className="mx-auto h-7 w-7 text-slate-500" />
                            <p className="text-xs text-slate-300 font-bold">El pedido está vacío</p>
                            <p className="text-[11px] text-slate-400">
                              Selecciona bebidas en el Menú para agregarlas.
                            </p>
                            <button
                              type="button"
                              onClick={() => setMobilePane('menu')}
                              className="lg:hidden mt-2 inline-flex items-center gap-1 rounded-xl bg-[#086CA2] px-3 py-1.5 text-xs font-black text-white shadow"
                            >
                              Ir al Menú de Bebidas →
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {/* Cortesías */}
                            {currentOrder.items.filter((i) => i.isComplimentary).length > 0 && (
                              <div>
                                <span className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-[#C659A2]">
                                  <Coffee className="h-3 w-3" /> Bebidas de Cortesía
                                </span>
                                {currentOrder.items
                                  .filter((i) => i.isComplimentary)
                                  .map((item) => (
                                    <OrderItemCard
                                      key={item.id}
                                      item={item}
                                      onEdit={() => handleOpenEdit(item)}
                                      onRemove={() => handleRemoveItem(item.id)}
                                    />
                                  ))}
                              </div>
                            )}

                            {/* Adicionales */}
                            {currentOrder.items.filter((i) => !i.isComplimentary).length > 0 && (
                              <div>
                                <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                  <ClipboardList className="h-3 w-3" /> Pedidos Adicionales
                                </p>
                                {currentOrder.items
                                  .filter((i) => !i.isComplimentary)
                                  .map((item) => (
                                    <OrderItemCard
                                      key={item.id}
                                      item={item}
                                      onEdit={() => handleOpenEdit(item)}
                                      onRemove={() => handleRemoveItem(item.id)}
                                    />
                                  ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* El pedido provisional se envía a Cocina únicamente al
                          iniciar la estadía, en la misma operación atómica. */}
                      <div className="pt-2 border-t border-slate-700/50 space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Total ítems nuevos: <strong className="text-white">{orderStats.total}</strong></span>
                          <span>{isAwaitingFirstStart ? 'Sin iniciar' : <>Pendientes: <strong className="text-amber-400">{orderStats.pending}</strong></>}</span>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                          {isAwaitingFirstStart ? <>
                            <button
                              type="button"
                              onClick={handleCancelPendingRegistration}
                              disabled={isCancellingRegistration || isStartingStay}
                              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <ArrowLeft className="h-4 w-4" /> {isCancellingRegistration ? 'Cancelando...' : 'Cancelar registro'}
                            </button>
                            <button
                              type="button"
                              onClick={handleStartStay}
                              disabled={isStartingStay || isCancellingRegistration}
                              className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black text-white shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${isExternalSale
                                ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-[#34d399]'
                                : 'bg-gradient-to-r from-[#086CA2] via-[#C659A2] to-[#F86A7B]'
                              }`}
                            >
                              <Play className="h-4 w-4" /> {isStartingStay
                                ? 'Confirmando...'
                                : isExternalSale
                                  ? orderStats.total > 0 ? `Confirmar Pedido y Enviar a Cocina (${orderStats.total})` : 'Confirmar y Enviar a Cocina'
                                  : orderStats.total > 0 ? `Iniciar y enviar a cocina (${orderStats.total})` : 'Iniciar estadía'
                              }
                            </button>
                          </> : <>
                            <button
                              type="button"
                              onClick={() => setMobilePane('menu')}
                              className="lg:hidden flex-1 py-2.5 rounded-xl bg-white/10 text-white text-xs font-bold hover:bg-white/15 transition text-center"
                            >
                              + Agregar más bebidas
                            </button>

                            <button
                              onClick={handleSendToKitchen}
                              disabled={
                                !currentOrder ||
                                currentOrder.items.length === 0 ||
                                orderStats.pending === 0 ||
                                addingItemId !== null ||
                                isSending
                              }
                              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#086CA2] via-[#C659A2] to-[#F86A7B] py-2.5 text-xs font-black text-white shadow-lg transition active:scale-95 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Bell className="h-4 w-4" />
                              Enviar a Cocina{orderStats.pending > 0 ? ` (${orderStats.pending} nuevas)` : ''}
                            </button>
                          </>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // ── Caso 2: GRUPO CONTRAÍDO / COLAPSADO (fila estándar) ──
              const allGroupOrders = group.orders || [];
              const allItems = allGroupOrders.flatMap((o) => o.items);
              // Una comanda creada pero sin sentAt aún no llegó a cocina. Debe
              // tener prioridad visual sobre los estados de preparación, para
              // que el mesero no crea que el chef ya recibió el pedido.
              const hasOrderAwaitingConfirmation = allGroupOrders.some(
                (order) => !order.sentAt && order.items.length > 0,
              );
              const totalReadyItems = allItems.filter((i) => i.status === 'LISTO').length;
              const totalCookingItems = allItems.filter((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE').length;
              const isOrderPartiallyReady = totalReadyItems > 0 && totalCookingItems > 0;
              const isOrderFullyReady = totalReadyItems > 0 && totalCookingItems === 0;
              const isOrderReady = totalReadyItems > 0;
              const allDelivered = allItems.length > 0 && allItems.every((i) => i.status === 'ENTREGADO' || i.status === 'CANCELADO');
              const totalItemCount = allItems.reduce((s, i) => s + i.quantity, 0);
              const groupTime = formatStrict24h(group.startTime, group.clientName);
              const isPendingRegistration = group.status === 'PENDIENTE';

              return (
                <div
                  key={group.id}
                  onClick={() => handleToggleGroup(group)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer ${isOrderReady
                    ? 'border-emerald-500/80 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.25)] ring-1 ring-emerald-500/40'
                    : 'border-white/8 bg-white/4 hover:bg-white/7 hover:border-white/15'
                    }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {isPendingRegistration ? <Receipt className="h-4 w-4 text-amber-300 shrink-0" /> : <Clock3 className="h-4 w-4 text-[#38bdf8] shrink-0" />}
                        <p className="text-xl font-black text-white tracking-tight">{isPendingRegistration ? 'Pedido previo' : groupTime}</p>
                        <span className="text-[11px] text-slate-400 font-semibold inline-flex items-center gap-1 bg-white/5 px-2 py-0.5 rounded-md">
                          <Users className="h-3 w-3" /> {group.peopleCount}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <div className="flex flex-col items-end gap-1">
                        {isPendingRegistration ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            <Clock3 className="h-3 w-3" /> Por iniciar
                          </span>
                        ) : hasOrderAwaitingConfirmation ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            <Clock3 className="h-3 w-3" /> Por confirmar
                          </span>
                        ) : isOrderFullyReady ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
                            <Bell className="h-3 w-3 animate-bounce" /> ¡Todo Listo ({totalReadyItems})!
                          </span>
                        ) : isOrderPartiallyReady ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
                            <Bell className="h-3 w-3 animate-bounce" /> {totalReadyItems} Listo(s) ·  {totalCookingItems} en prep.
                          </span>
                        ) : totalCookingItems > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-400 bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 rounded-full">
                            <ChefHat className="h-3 w-3" /> En cocina ({totalCookingItems})
                          </span>
                        ) : allDelivered ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-900/30 text-emerald-300 border border-emerald-700/30">
                            <CheckCircle2 className="h-3 w-3" /> Entregado
                          </span>
                        ) : totalItemCount > 0 ? (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-white/10 text-slate-300">
                            {totalItemCount} ítem{totalItemCount !== 1 ? 's' : ''}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            Sin pedido
                          </span>
                        )}
                        {group.pendingComplimentary ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C659A2]">
                            <Coffee className="h-3 w-3" /> Falta cortesía
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Cortesías pedidas
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleGroup(group);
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

      {/* ========================================= */}
      {/* MODAL: EDITAR ÍTEM DEL PEDIDO             */}
      {/* ========================================= */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#1e2d45] rounded-3xl border border-slate-600/40 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-black text-white">Editar Ítem del Pedido</h3>
                <p className="text-xs text-slate-400 mt-0.5">{editingItem.menuItem.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white/5 hover:text-slate-300"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Cantidad */}
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-2">Cantidad</label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setEditForm((f) => ({ ...f, quantity: Math.max(1, f.quantity - 1) }))}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/8 text-white transition hover:bg-white/15"
                  aria-label="Restar uno"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-xl font-black text-white w-8 text-center">{editForm.quantity}</span>
                <button
                  type="button"
                  onClick={() => setEditForm((f) => ({ ...f, quantity: Math.min(20, f.quantity + 1) }))}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/8 text-white transition hover:bg-white/15"
                  aria-label="Sumar uno"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {['FRAPPE', 'BEBIDA_FRIA'].includes(editingItem.menuItem.category) && (
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1.5">
                  Agrandados <span className="text-[#fcd34d]">(+ Bs {Number(editingItem.upsizeUnitPrice || 4).toFixed(2)} c/u)</span>
                </label>
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => setEditForm((f) => ({ ...f, upsizeQuantity: Math.max(0, f.upsizeQuantity - 1) }))} className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/8 text-white transition hover:bg-white/15" aria-label="Restar agrandado"><Minus className="h-4 w-4" /></button>
                  <span className="text-xl font-black text-[#fcd34d] w-8 text-center">{editForm.upsizeQuantity}</span>
                  <button type="button" onClick={() => setEditForm((f) => ({ ...f, upsizeQuantity: Math.min(f.quantity, f.upsizeQuantity + 1) }))} className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fbbf24]/15 text-[#fcd34d] transition hover:bg-[#fbbf24]/25" aria-label="Sumar agrandado"><Plus className="h-4 w-4" /></button>
                  <span className="text-[10px] text-slate-500">de {editForm.quantity} bebida(s)</span>
                </div>
              </div>
            )}

            {/* Notas */}
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1">
                Nota especial (opcional)
              </label>
              <textarea
                placeholder="Instrucción especial para cocina..."
                value={editForm.notes}
                onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none resize-none"
              />
            </div>

            {/* Botones */}
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setEditingItem(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/8 text-slate-300 text-xs font-bold hover:bg-white/15 transition"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveEdit}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#086CA2] to-[#C659A2] text-white text-xs font-black shadow-md hover:opacity-90 transition"
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUBCOMPONENTE: Tarjeta de ítem en el pedido
// ─────────────────────────────────────────────────────────────────────────────

function OrderItemCard({
  item,
  onEdit,
  onRemove,
}: {
  item: OrderItemData;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const canEdit = item.status === 'PENDIENTE';

  return (
    <div className="flex justify-center items-center gap-3 p-3 rounded-2xl bg-white/4 border border-white/8 mb-2">
      <div className="flex-1 min-w-0">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <p className="min-w-0 break-words text-sm font-black text-white leading-snug">
            {item.menuItem.name}
          </p>
          <span className="shrink-0 rounded-xl bg-sky-500/20 px-2.5 py-1 text-center leading-none text-sky-100 ring-1 ring-sky-400/35">
            <strong className="text-sm font-black">{item.quantity}</strong>
            <span className="ml-1 text-[9px] font-bold uppercase">{item.quantity === 1 ? 'unidad' : 'unidades'}</span>
          </span>
        </div>

        {item.notes && (
          <p className="text-[11px] text-slate-500 italic mt-0.5">{item.notes}</p>
        )}
        {item.upsizeQuantity > 0 && (
          <p className="text-[10px] font-bold text-[#fcd34d] mt-0.5">{item.upsizeQuantity} agrandado{item.upsizeQuantity !== 1 ? 's' : ''}</p>
        )}
      </div>

      {canEdit && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg bg-white/8 p-1.5 text-slate-400 transition hover:bg-white/15 hover:text-white"
            title="Editar"
            aria-label="Editar"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="rounded-lg bg-rose-500/10 p-1.5 text-rose-400 transition hover:bg-rose-500/25"
            title="Eliminar"
            aria-label="Eliminar"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function BatchItemRow({ item }: { item: OrderItemData }) {
  const fulfillment = getItemFulfillment(item);
  const isReady = fulfillment.readyToDeliver > 0;
  const isDelivered = fulfillment.isFullyDelivered;
  const isCooking = !fulfillment.isFullyPrepared;
  const isPartiallyDelivered = fulfillment.delivered > 0 && !fulfillment.isFullyDelivered;

  return (
    <div
      className={`flex flex-col gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition ${isReady
        ? 'bg-emerald-500/15 border-emerald-500/35 text-white shadow-sm ring-1 ring-emerald-500/30'
        : isDelivered
          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-100'
          : 'bg-sky-500/10 border-sky-500/20 text-slate-200'
        }`}
    >
      <div className="min-w-0 flex flex-1 items-center justify-between gap-2">
        <span className={`min-w-0 break-words text-sm font-black ${isReady ? 'text-emerald-200' : isCooking ? 'text-sky-200' : ''}`}>
          {item.menuItem.name}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <span className={`rounded-xl px-2.5 py-1 text-center leading-none ${isDelivered || isReady ? 'bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/40' : 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/35'}`}>
            <strong className="text-sm font-black">{item.quantity}</strong>
            <span className="ml-1 text-[9px] font-bold uppercase">{item.quantity === 1 ? 'unidad' : 'unidades'}</span>
          </span>
          <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${isReady ? 'bg-emerald-500/15 text-emerald-300' : isPartiallyDelivered ? 'bg-amber-500/15 text-amber-300' : isCooking ? 'bg-sky-500/15 text-sky-300' : 'bg-white/8 text-slate-300'}`} title={isDelivered ? 'Entregado' : isPartiallyDelivered ? 'Entrega parcial' : isReady ? `${fulfillment.readyToDeliver} listo(s)` : isCooking ? 'En preparación' : 'Pendiente'} aria-label={isDelivered ? 'Entregado' : isPartiallyDelivered ? 'Entrega parcial' : isReady ? 'Listo' : isCooking ? 'En preparación' : 'Pendiente'}>{isDelivered || isReady ? <CheckCircle2 className="h-4 w-4" /> : isCooking ? <ChefHat className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}</span>
        </div>
      </div>
      {item.upsizeQuantity > 0 && <span className="text-[10px] font-bold text-[#fcd34d] w-full">{item.upsizeQuantity} agrandado{item.upsizeQuantity !== 1 ? 's' : ''}</span>}
      {item.notes && <span className="text-[10px] italic text-yellow-300 w-full truncate">Nota: {item.notes}</span>}
    </div>
  );
}
