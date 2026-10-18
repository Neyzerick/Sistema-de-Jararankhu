'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  Bell,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Coffee,
  CupSoda,
  IceCreamBowl,
  GlassWater,
  Leaf,
  Martini,
  Minus,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Snowflake,
  Sprout,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';

// ─────────────────────────────────────────────────────────────────────────────
// INTERFACES
// ─────────────────────────────────────────────────────────────────────────────

interface MenuItemData {
  id: number;
  name: string;
  description?: string;
  category: string;      // BEBIDA_FRIA | BEBIDA_CALIENTE
  subcategory?: string;  // COCTEL | SODA | FRAPPE | CAFE | TE | INFUSION
  isComplimentary: boolean;
  isAvailable: boolean;
  displayOrder: number;
}

interface OrderItemData {
  id: string;
  orderId: string;
  menuItemId: number;
  quantity: number;
  variant?: string;
  notes?: string;
  isComplimentary: boolean;
  status: string;
  menuItem: MenuItemData;
}

interface OrderData {
  id: string;
  stayId: string;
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
  attendedBy: { id: string; username: string };
  order: OrderData | null;
  pendingComplimentary: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

const CATEGORY_LABELS: Record<string, string> = {
  BEBIDA_FRIA: 'Bebidas Frías',
  BEBIDA_CALIENTE: 'Bebidas Calientes',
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
  PENDIENTE:      { label: 'Pendiente',       cls: 'bg-[#EBB744]/15 text-[#fcd34d] border border-[#fbbf24]/35' },
  EN_PREPARACION: { label: 'En preparación',  cls: 'bg-[#0387C0]/15 text-[#7dd3fc] border border-[#38bdf8]/35' },
  LISTO:          { label: 'Listo',            cls: 'bg-[#058148]/20 text-[#6ee7b7] border border-[#34d399]/35' },
  ENTREGADO:      { label: 'Entregado',        cls: 'bg-white/8 text-slate-300 border border-white/10' },
  CANCELADO:      { label: 'Cancelado',        cls: 'bg-[#F86A7B]/15 text-[#fda4af] border border-[#fb7185]/35' },
};

function formatTime(dateStr: string) {
  try {
    return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch { return '--:--'; }
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENTE PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────

export default function OrdersPage() {
  const { user } = useAuth();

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

  // Modal de edición de ítem
  const [editingItem, setEditingItem] = useState<OrderItemData | null>(null);
  const [editForm, setEditForm] = useState({ quantity: 1, variant: '', notes: '' });

  // Orden activa search en grupos
  const [groupSearch, setGroupSearch] = useState('');

  // Panel visible en móvil: solo 2 secciones ('groups' para Grupos y Pedidos, 'menu' para el Menú)
  const [mobilePane, setMobilePane] = useState<'groups' | 'menu'>('groups');

  // ───────────────────────────────────────────────────────────────────────────
  // CARGA DE DATOS
  // ───────────────────────────────────────────────────────────────────────────

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [groupsData, menuData] = await Promise.all([
        apiFetch<ActiveGroupData[]>('/orders/active-groups'),
        apiFetch<MenuItemData[]>('/orders/menu'),
      ]);
      setGroups(groupsData);
      setMenuItems(menuData);

      // Actualizar selectedGroup si sigue activo
      if (selectedGroup) {
        const refreshed = groupsData.find((g) => g.id === selectedGroup.id);
        if (refreshed) {
          setSelectedGroup(refreshed);
          if (refreshed.order) setCurrentOrder(refreshed.order);
        }
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al cargar datos' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  // Auto-refresh cada 15 segundos para ver cambios del cocinero
  useEffect(() => {
    const interval = setInterval(loadData, 15000);
    return () => clearInterval(interval);
  }, [selectedGroup?.id]);

  // ───────────────────────────────────────────────────────────────────────────
  // SELECCIÓN Y DESPLIEGUE DE GRUPO → ABRIR PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  const handleSelectGroup = async (group: ActiveGroupData) => {
    setSelectedGroup(group);

    if (group.order) {
      setCurrentOrder(group.order);
      return;
    }

    // Crear / obtener pedido
    try {
      setOrderLoading(true);
      const order = await apiFetch<OrderData>(`/orders/stay/${group.id}`, { method: 'POST' });
      setCurrentOrder(order);
      setSelectedGroup({ ...group, order });
      setGroups((prev) =>
        prev.map((g) => (g.id === group.id ? { ...g, order } : g)),
      );
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al abrir pedido' });
    } finally {
      setOrderLoading(false);
    }
  };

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
        setCurrentOrder(targetOrder);
        setSelectedGroup({ ...selectedGroup, order: targetOrder });
        setGroups((prev) =>
          prev.map((g) => (g.id === selectedGroup.id ? { ...g, order: targetOrder } : g)),
        );
      } catch (err: any) {
        setFeedback({ type: 'error', message: err.message || 'Error al preparar pedido del grupo' });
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
      setCurrentOrder(updated);
      // Actualizar en la lista de grupos
      setGroups((prev) =>
        prev.map((g) => (g.id === selectedGroup?.id ? { ...g, order: updated } : g)),
      );
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al agregar ítem' });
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
      setCurrentOrder(updated);
      setGroups((prev) =>
        prev.map((g) => (g.id === selectedGroup?.id ? { ...g, order: updated } : g)),
      );
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al eliminar ítem' });
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // EDITAR ÍTEM (cantidad / notas)
  // ───────────────────────────────────────────────────────────────────────────

  const handleOpenEdit = (item: OrderItemData) => {
    setEditingItem(item);
    setEditForm({
      quantity: item.quantity,
      variant: item.variant || '',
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
            variant: editForm.variant || undefined,
            notes: editForm.notes || undefined,
          }),
        },
      );
      setCurrentOrder(updated);
      setGroups((prev) =>
        prev.map((g) => (g.id === selectedGroup?.id ? { ...g, order: updated } : g)),
      );
      setEditingItem(null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al actualizar ítem' });
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // ENVIAR A COCINA
  // ───────────────────────────────────────────────────────────────────────────

  const handleSendToKitchen = async () => {
    if (!currentOrder) return;
    try {
      const updated = await apiFetch<OrderData>(`/orders/${currentOrder.id}/send-to-kitchen`, {
        method: 'POST',
      });
      setCurrentOrder(updated);
      setGroups((prev) =>
        prev.map((g) => (g.id === selectedGroup?.id ? { ...g, order: updated } : g)),
      );
      setFeedback({ type: 'success', message: '¡Pedido enviado a cocina exitosamente!' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al enviar a cocina' });
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // MENÚ FILTRADO
  // ───────────────────────────────────────────────────────────────────────────

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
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

  // Contadores del pedido actual
  const orderStats = useMemo(() => {
    if (!currentOrder) return { total: 0, complimentary: 0, pending: 0 };
    const total = currentOrder.items.reduce((s, i) => s + i.quantity, 0);
    const complimentary = currentOrder.items
      .filter((i) => i.isComplimentary)
      .reduce((s, i) => s + i.quantity, 0);
    const pending = currentOrder.items.filter((i) => i.status === 'PENDIENTE').length;
    return { total, complimentary, pending };
  }, [currentOrder]);

  const maxComplimentary = selectedGroup?.peopleCount ?? 0;
  const complimentaryLeft = Math.max(0, maxComplimentary - orderStats.complimentary);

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
    `flex-1 rounded-xl py-2 text-[11px] font-black transition ${
      active ? 'bg-[#086CA2] text-white shadow-sm' : 'bg-white/5 text-slate-400 hover:bg-white/10'
    }`;

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden lg:flex-row lg:gap-0">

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
        className={`${
          mobilePane === 'menu' ? 'flex' : 'hidden'
        } lg:flex flex-col w-full lg:w-1/2 border-r border-slate-700/40 bg-[#0f172a] min-h-0 overflow-hidden`}
      >
        {/* Encabezado del Menú */}
        <div className="px-4 pt-5 pb-3 border-b border-slate-700/30 sm:px-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="flex items-center gap-2 text-base font-black text-white">
              <ClipboardList className="h-4 w-4 text-[#5ec3f5]" /> Menú de Bebidas
            </h3>
            <span className="text-xs text-slate-400 font-semibold">
              {filteredMenu.length} bebida{filteredMenu.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Banner de grupo activo */}
          {selectedGroup ? (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-[#086CA2]/25 to-[#C659A2]/25 border border-[#086CA2]/40 px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-black text-white truncate">
                  Agregando a: <span className="text-[#5ec3f5]">{selectedGroup.clientName}</span> ({selectedGroup.peopleCount} pers.)
                </p>
                {complimentaryLeft > 0 ? (
                  <p className="text-[11px] text-amber-300 font-bold mt-0.5">
                    ☕ Tienes {complimentaryLeft} cortesía(s) por asignar
                  </p>
                ) : (
                  <p className="text-[11px] text-emerald-400 font-semibold mt-0.5">
                    ✓ Todas las cortesías asignadas (puedes agregar adicionales)
                  </p>
                )}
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
              <span>👉 Selecciona o despliega un grupo a la derecha para cargar bebidas a su orden.</span>
              <button
                type="button"
                onClick={() => setMobilePane('groups')}
                className="lg:hidden shrink-0 rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white ml-2"
              >
                Ver Grupos →
              </button>
            </div>
          )}

          {/* Filtros */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-2xl px-3 py-2 flex-1">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <input
                type="text"
                placeholder="Buscar bebida..."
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
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                    menuCategory === cat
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
        </div>

        {/* Catálogo de Ítems del Menú */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 sm:px-6">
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

                      {/* Cuadrícula: 1 columna en celular, máximo 3 en computadora */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-2">
                        {items.map((item) => {
                          const isAdding = addingItemId === item.id;
                          const countInOrder = currentOrder?.items
                            .filter((oi) => oi.menuItemId === item.id)
                            .reduce((s, oi) => s + oi.quantity, 0) ?? 0;

                          return (
                            <div
                              key={item.id}
                              className="flex flex-col justify-between rounded-2xl border border-white/8 bg-white/4 p-2.5 hover:border-white/15 hover:bg-white/7 transition group shadow-sm"
                            >
                              {/* Nombre + descripción + badge */}
                              <div className="mb-2">
                                <div className="flex items-start justify-between gap-1">
                                  <p className="text-xs font-black text-white leading-snug line-clamp-1" title={item.name}>
                                    {item.name}
                                  </p>
                                  {countInOrder > 0 && (
                                    <span className="shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#086CA2]/30 text-[#5ec3f5] border border-[#086CA2]/40">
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

                              {/* Botones solo con ícono: Café para cortesía, + para adicional */}
                              <div className="flex gap-1.5 mt-auto pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleAddItem(item, true)}
                                  disabled={isAdding || (!!selectedGroup && complimentaryLeft === 0)}
                                  className="flex flex-1 items-center justify-center rounded-xl border border-[#C659A2]/30 bg-[#C659A2]/20 py-2 text-[#e87fd0] transition hover:bg-[#C659A2]/35 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
                                  title={
                                    !selectedGroup
                                      ? 'Selecciona un grupo primero'
                                      : complimentaryLeft === 0
                                      ? 'Todas las cortesías ya asignadas'
                                      : 'Agregar como cortesía'
                                  }
                                  aria-label="Agregar como cortesía"
                                >
                                  <Coffee className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAddItem(item, false)}
                                  disabled={isAdding}
                                  className="flex flex-1 items-center justify-center rounded-xl border border-white/10 bg-white/8 py-2 text-slate-300 transition hover:bg-white/15 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
                                  title={!selectedGroup ? 'Selecciona un grupo primero' : 'Agregar como pedido adicional'}
                                  aria-label="Agregar como pedido adicional"
                                >
                                  <Plus className="h-4 w-4" />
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
              No se encontraron bebidas con ese filtro.
            </div>
          )}
        </div>
      </div>

      {/* ====================================================== */}
      {/* PANEL DERECHO: GRUPOS Y PEDIDOS (50% en desktop)       */}
      {/* ====================================================== */}
      <div
        className={`${
          mobilePane === 'groups' ? 'flex' : 'hidden'
        } lg:flex flex-col w-full lg:w-1/2 bg-[#0d1528] min-h-0 overflow-hidden`}
      >
        {/* Encabezado */}
        <div className="px-5 pt-5 pb-3 border-b border-slate-700/40">
          <div className="flex items-center justify-between mb-1">
            <h1 className="text-base font-black text-white tracking-tight flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[#5ec3f5]" /> Consumos y Pedidos
            </h1>
            <button
              type="button"
              onClick={loadData}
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
            className={`mx-4 mb-2 flex items-center justify-between px-3 py-2 rounded-2xl text-xs font-bold ${
              feedback.type === 'success'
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
              const hasOrder = !!group.order;
              const itemCount = group.order?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
              const sentToKitchen = group.order?.status === 'EN_PREPARACION' || group.order?.status === 'LISTO';

              // ── Caso 1: GRUPO DESPLEGADO CON SU COMANDA / PEDIDO ──
              if (isExpanded) {
                return (
                  <div
                    key={group.id}
                    className="w-full rounded-2xl border-2 border-[#086CA2]/80 bg-gradient-to-b from-[#111e38] to-[#0c162c] shadow-2xl overflow-hidden transition"
                  >
                    {/* Cabecera del grupo desplegado */}
                    <div className="p-3.5 border-b border-slate-700/50 flex items-center justify-between gap-2 bg-white/5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-black text-white truncate">{group.clientName}</h3>
                          <span className="text-xs text-slate-300 font-semibold inline-flex items-center gap-1 bg-white/10 px-2 py-0.5 rounded-full">
                            <Users className="h-3 w-3" /> {group.peopleCount} pers.
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Entrada: {formatTime(group.startTime)} · Atiende: @{group.attendedBy.username}
                        </p>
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

                    {/* Contenido del Pedido */}
                    <div className="p-3.5 space-y-3">
                      {/* Badge de cortesías */}
                      {complimentaryLeft > 0 ? (
                        <div className="flex items-center gap-2 bg-amber-500/15 border border-amber-500/30 rounded-xl px-3 py-2">
                          <Coffee className="h-4 w-4 text-amber-400 shrink-0" />
                          <div>
                            <p className="text-xs font-black text-amber-300">
                              {complimentaryLeft} bebida{complimentaryLeft !== 1 ? 's' : ''} de cortesía pendiente{complimentaryLeft !== 1 ? 's' : ''}
                            </p>
                            <p className="text-[10px] text-amber-500 font-semibold">
                              {orderStats.complimentary} de {maxComplimentary} asignadas
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-1.5">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          <p className="text-xs font-black text-emerald-300">
                            Todas las cortesías asignadas ({maxComplimentary}/{maxComplimentary})
                          </p>
                        </div>
                      )}

                      {/* Estado del pedido */}
                      {currentOrder && (
                        <div className="flex items-center justify-between text-xs">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${STATUS_BADGE[currentOrder.status]?.cls || ''}`}>
                            {STATUS_BADGE[currentOrder.status]?.label || currentOrder.status}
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
                            Selecciona bebidas en el Menú (a la izquierda) para agregarlas.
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

                      {/* Resumen y botón Enviar a Cocina */}
                      <div className="pt-2 border-t border-slate-700/50 space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Total de ítems: <strong className="text-white">{orderStats.total}</strong></span>
                          <span>Pendientes: <strong className="text-amber-400">{orderStats.pending}</strong></span>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                          <button
                            type="button"
                            onClick={() => setMobilePane('menu')}
                            className="lg:hidden flex-1 py-2.5 rounded-xl bg-white/10 text-white text-xs font-bold hover:bg-white/15 transition text-center"
                          >
                            + Agregar más bebidas
                          </button>
                          <button
                            onClick={handleSendToKitchen}
                            disabled={!currentOrder || currentOrder.items.length === 0 || currentOrder.status === 'EN_PREPARACION' || currentOrder.status === 'LISTO'}
                            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#086CA2] via-[#C659A2] to-[#F86A7B] py-2.5 text-xs font-black text-white shadow-lg transition active:scale-95 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {currentOrder?.status === 'EN_PREPARACION' ? (
                              <>
                                <ChefHat className="h-4 w-4" /> Enviado a Cocina
                              </>
                            ) : currentOrder?.status === 'LISTO' ? (
                              <>
                                <CheckCircle2 className="h-4 w-4" /> Pedido Listo
                              </>
                            ) : (
                              <>
                                <Bell className="h-4 w-4" /> Enviar a Cocina
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // ── Caso 2: GRUPO CONTRAÍDO / COLAPSADO (fila estándar) ──
              return (
                <div
                  key={group.id}
                  className="w-full text-left p-3.5 rounded-2xl border border-white/8 bg-white/4 hover:bg-white/7 hover:border-white/15 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-black text-white truncate">{group.clientName}</p>
                        <span className="text-[11px] text-slate-400 font-semibold inline-flex items-center gap-1">
                          <Users className="h-3 w-3" /> {group.peopleCount}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Entrada: {formatTime(group.startTime)} · @{group.attendedBy.username}
                      </p>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <div className="flex flex-col items-end gap-1">
                        {hasOrder ? (
                          <>
                            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-white/10 text-slate-300">
                              {itemCount} ítem{itemCount !== 1 ? 's' : ''}
                            </span>
                            {sentToKitchen && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-400">
                                <ChefHat className="h-3 w-3" /> En cocina
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            Sin pedido
                          </span>
                        )}
                        {group.pendingComplimentary && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C659A2]">
                            <Coffee className="h-3 w-3" /> Cortesía
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleGroup(group)}
                        className="flex items-center gap-1 rounded-xl bg-white/10 hover:bg-[#086CA2] hover:text-white px-3 py-1.5 text-xs font-bold text-slate-200 transition shadow-sm"
                      >
                        <span>Ver Pedido</span>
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

            {/* Variante */}
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1">
                Variante / Especificación (opcional)
              </label>
              <input
                type="text"
                placeholder="Ej: con limón, sin azúcar, extra frío..."
                value={editForm.variant}
                onChange={(e) => setEditForm((f) => ({ ...f, variant: e.target.value }))}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#086CA2]/40"
              />
            </div>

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
  const badge = STATUS_BADGE[item.status] || STATUS_BADGE['PENDIENTE'];

  return (
    <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/4 border border-white/8 mb-2">
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-1">
          <p className="text-xs font-black text-white leading-snug truncate">
            {item.menuItem.name}
          </p>
          <span className="shrink-0 text-[10px] font-black text-slate-400">×{item.quantity}</span>
        </div>

        {item.variant && (
          <p className="text-[11px] text-[#C659A2] font-semibold mt-0.5">{item.variant}</p>
        )}
        {item.notes && (
          <p className="text-[11px] text-slate-500 italic mt-0.5">{item.notes}</p>
        )}

        <div className="flex items-center gap-1.5 mt-1.5">
          {item.isComplimentary && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#C659A2]/20 text-[#e87fd0]">
              Cortesía
            </span>
          )}
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${badge.cls}`}>
            {badge.label}
          </span>
        </div>
      </div>

      {canEdit && (
        <div className="flex flex-col gap-1 shrink-0">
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
