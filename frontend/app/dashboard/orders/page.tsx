'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';

// ─────────────────────────────────────────────────────────────────────────────
// INTERFACES
// ─────────────────────────────────────────────────────────────────────────────

interface MenuItemData {
  id: string;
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
  menuItemId: string;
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
  complimentaryDrinkClaimed: boolean;
  table?: { id: string; name: string; number: number } | null;
  attendedBy: { id: string; username: string };
  order: OrderData | null;
  pendingComplimentary: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

const CATEGORY_LABELS: Record<string, string> = {
  BEBIDA_FRIA: '🧊 Bebidas Frías',
  BEBIDA_CALIENTE: '☕ Bebidas Calientes',
};

const SUBCATEGORY_LABELS: Record<string, string> = {
  COCTEL: '🍹 Cocteles de la Casa',
  SODA: '🥤 Sodas Personales',
  FRAPPE: '🥛 Frappes',
  CAFE: '☕ Café',
  TE: '🍵 Té',
  INFUSION: '🌿 Infusiones',
};

const SUBCATEGORY_ORDER: Record<string, number> = {
  COCTEL: 1, SODA: 2, FRAPPE: 3, CAFE: 4, TE: 5, INFUSION: 6,
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDIENTE:      { label: 'Pendiente',       cls: 'bg-amber-100 text-amber-800 border border-amber-200' },
  EN_PREPARACION: { label: 'En preparación',  cls: 'bg-blue-100 text-blue-800 border border-blue-200' },
  LISTO:          { label: 'Listo',            cls: 'bg-emerald-100 text-emerald-800 border border-emerald-200' },
  ENTREGADO:      { label: 'Entregado',        cls: 'bg-slate-100 text-slate-600 border border-slate-200' },
  CANCELADO:      { label: 'Cancelado',        cls: 'bg-rose-100 text-rose-700 border border-rose-200' },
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
  const [addingItemId, setAddingItemId] = useState<string | null>(null);

  // Modal de edición de ítem
  const [editingItem, setEditingItem] = useState<OrderItemData | null>(null);
  const [editForm, setEditForm] = useState({ quantity: 1, variant: '', notes: '' });

  // Orden activa search en grupos
  const [groupSearch, setGroupSearch] = useState('');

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
  // SELECCIÓN DE GRUPO → ABRIR PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  const handleSelectGroup = async (group: ActiveGroupData) => {
    setSelectedGroup(group);
    setMenuSearch('');
    setMenuCategory('ALL');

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
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al abrir pedido' });
    } finally {
      setOrderLoading(false);
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // AGREGAR ÍTEM AL PEDIDO
  // ───────────────────────────────────────────────────────────────────────────

  const handleAddItem = async (menuItem: MenuItemData, isComplimentary = false) => {
    if (!currentOrder) return;
    setAddingItemId(menuItem.id);
    try {
      const updated = await apiFetch<OrderData>(`/orders/${currentOrder.id}/items`, {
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
        g.attendedBy.username.toLowerCase().includes(q) ||
        (g.table?.name || '').toLowerCase().includes(q),
    );
  }, [groups, groupSearch]);

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-full gap-0 overflow-hidden">

      {/* ======================================== */}
      {/* PANEL IZQUIERDO: LISTA DE GRUPOS ACTIVOS  */}
      {/* ======================================== */}
      <div className={`flex flex-col border-r border-slate-200/40 bg-[#0d1528] transition-all duration-300 ${selectedGroup ? 'w-80 shrink-0' : 'flex-1'}`}>

        {/* Encabezado */}
        <div className="px-5 pt-6 pb-4 border-b border-slate-700/40">
          <div className="flex items-center justify-between mb-1">
            <h1 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
              <span>🧾</span> Consumos y Pedidos
            </h1>
            <button
              onClick={loadData}
              className="text-xs text-slate-400 hover:text-slate-200 transition px-2 py-1 rounded-lg hover:bg-white/5"
              title="Actualizar grupos"
            >
              ↻
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {groups.length} grupo{groups.length !== 1 ? 's' : ''} activo{groups.length !== 1 ? 's' : ''}
          </p>
        </div>

        {/* Búsqueda de grupos */}
        <div className="px-4 pt-3 pb-2">
          <div className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-2xl border border-white/10">
            <span className="text-slate-500 text-xs">🔍</span>
            <input
              type="text"
              placeholder="Buscar grupo..."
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
            <button onClick={() => setFeedback(null)} className="ml-2 shrink-0">✕</button>
          </div>
        )}

        {/* Lista de Grupos */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
          {isLoading && groups.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-500">Cargando grupos...</div>
          ) : filteredGroups.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <span className="text-3xl block">👥</span>
              <p className="text-xs text-slate-500 font-semibold">
                No hay grupos activos
              </p>
              <p className="text-[11px] text-slate-600">
                Los grupos se registran desde el módulo de Estadías y Tiempo.
              </p>
            </div>
          ) : (
            filteredGroups.map((group) => {
              const isSelected = selectedGroup?.id === group.id;
              const hasOrder = !!group.order;
              const itemCount = group.order?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
              const sentToKitchen = group.order?.status === 'EN_PREPARACION' || group.order?.status === 'LISTO';

              return (
                <button
                  key={group.id}
                  onClick={() => handleSelectGroup(group)}
                  className={`w-full text-left p-4 rounded-2xl border transition ${
                    isSelected
                      ? 'bg-gradient-to-br from-[#086CA2]/30 to-[#C659A2]/20 border-[#086CA2]/60 shadow-lg'
                      : 'bg-white/4 border-white/8 hover:bg-white/8 hover:border-white/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-black text-white truncate">{group.clientName}</p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-[11px] text-slate-400 font-semibold">
                          👥 {group.peopleCount} personas
                        </span>
                        {group.table && (
                          <span className="text-[11px] text-slate-500">
                            🪑 {group.table.name}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Entrada: {formatTime(group.startTime)} · @{group.attendedBy.username}
                      </p>
                    </div>

                    <div className="shrink-0 flex flex-col items-end gap-1">
                      {hasOrder ? (
                        <>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
                            {itemCount} ítem{itemCount !== 1 ? 's' : ''}
                          </span>
                          {sentToKitchen && (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                              🍳 En cocina
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                          Sin pedido
                        </span>
                      )}

                      {group.pendingComplimentary && (
                        <span className="text-[10px] font-bold text-[#C659A2]">
                          ☕ Cortesía pendiente
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* ====================================================== */}
      {/* PANEL CENTRAL/DERECHO: PEDIDO ACTIVO + MENÚ            */}
      {/* ====================================================== */}
      {selectedGroup ? (
        <div className="flex flex-1 min-w-0 overflow-hidden">

          {/* ── Panel del Pedido Actual ── */}
          <div className="flex flex-col w-80 shrink-0 border-r border-slate-700/30 bg-[#111827]">

            {/* Encabezado del grupo seleccionado */}
            <div className="px-5 pt-5 pb-4 border-b border-slate-700/40">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-white">{selectedGroup.clientName}</h2>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-xs text-slate-400">👥 {selectedGroup.peopleCount} personas</span>
                    {selectedGroup.table && (
                      <span className="text-xs text-slate-500">🪑 {selectedGroup.table.name}</span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => { setSelectedGroup(null); setCurrentOrder(null); }}
                  className="text-slate-500 hover:text-slate-300 text-lg shrink-0"
                >
                  ✕
                </button>
              </div>

              {/* Badge de cortesías pendientes */}
              {complimentaryLeft > 0 ? (
                <div className="mt-3 flex items-center gap-2 bg-amber-500/10 border border-amber-500/25 rounded-2xl px-3 py-2">
                  <span className="text-base">☕</span>
                  <div>
                    <p className="text-xs font-black text-amber-400">
                      {complimentaryLeft} bebida{complimentaryLeft !== 1 ? 's' : ''} de cortesía pendiente{complimentaryLeft !== 1 ? 's' : ''}
                    </p>
                    <p className="text-[11px] text-amber-600">
                      {orderStats.complimentary} de {maxComplimentary} asignadas
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/25 rounded-2xl px-3 py-2">
                  <span className="text-base">✅</span>
                  <p className="text-xs font-black text-emerald-400">
                    Todas las cortesías asignadas ({maxComplimentary}/{maxComplimentary})
                  </p>
                </div>
              )}

              {/* Estado del pedido */}
              {currentOrder && (
                <div className="mt-2 flex items-center justify-between">
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${STATUS_BADGE[currentOrder.status]?.cls || ''}`}>
                    {STATUS_BADGE[currentOrder.status]?.label || currentOrder.status}
                  </span>
                  <span className="text-[11px] text-slate-500 font-semibold">
                    Por: @{currentOrder.user.username}
                  </span>
                </div>
              )}
            </div>

            {/* Lista de ítems del pedido */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
              {orderLoading ? (
                <div className="text-center py-8 text-xs text-slate-500">Cargando pedido...</div>
              ) : !currentOrder || currentOrder.items.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <span className="text-3xl block">🍹</span>
                  <p className="text-xs text-slate-500 font-semibold">
                    El pedido está vacío
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Selecciona ítems del menú para agregarlos.
                  </p>
                </div>
              ) : (
                <>
                  {/* Separación cortesías / adicionales */}
                  {currentOrder.items.filter((i) => i.isComplimentary).length > 0 && (
                    <div>
                      <p className="text-[10px] uppercase font-extrabold text-[#C659A2] tracking-widest mb-1.5">
                        ☕ Bebidas de Cortesía
                      </p>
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

                  {currentOrder.items.filter((i) => !i.isComplimentary).length > 0 && (
                    <div>
                      <p className="text-[10px] uppercase font-extrabold text-slate-400 tracking-widest mb-1.5">
                        🧾 Pedidos Adicionales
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
                </>
              )}
            </div>

            {/* Footer: Enviar a cocina */}
            <div className="px-4 pb-5 pt-3 border-t border-slate-700/40 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>Total de ítems: <strong className="text-white">{orderStats.total}</strong></span>
                <span>Pendientes: <strong className="text-amber-400">{orderStats.pending}</strong></span>
              </div>
              <button
                onClick={handleSendToKitchen}
                disabled={!currentOrder || currentOrder.items.length === 0 || currentOrder.status === 'EN_PREPARACION' || currentOrder.status === 'LISTO'}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#086CA2] via-[#C659A2] to-[#F86A7B] text-white text-xs font-black shadow-lg hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition transform active:scale-95"
              >
                {currentOrder?.status === 'EN_PREPARACION'
                  ? '🍳 Enviado a Cocina'
                  : currentOrder?.status === 'LISTO'
                  ? '✅ Pedido Listo'
                  : '🔔 Enviar a Cocina'}
              </button>
            </div>
          </div>

          {/* ── Panel del Menú ── */}
          <div className="flex flex-col flex-1 min-w-0 bg-[#0f172a]">

            {/* Encabezado del Menú */}
            <div className="px-6 pt-5 pb-4 border-b border-slate-700/30">
              <h3 className="text-base font-black text-white mb-3">📋 Menú de Bebidas de Cortesía</h3>

              {/* Filtros */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-2xl px-3 py-2 flex-1">
                  <span className="text-slate-500 text-xs">🔍</span>
                  <input
                    type="text"
                    placeholder="Buscar bebida..."
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-slate-200 placeholder-slate-500 focus:outline-none w-full"
                  />
                  {menuSearch && (
                    <button onClick={() => setMenuSearch('')} className="text-slate-500 hover:text-slate-300 text-xs">✕</button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {(['ALL', 'BEBIDA_FRIA', 'BEBIDA_CALIENTE'] as const).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setMenuCategory(cat)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition ${
                        menuCategory === cat
                          ? 'bg-[#086CA2] text-white shadow-sm'
                          : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                      }`}
                    >
                      {cat === 'ALL' ? 'Todas' : cat === 'BEBIDA_FRIA' ? '🧊 Frías' : '☕ Calientes'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Aviso cortesías */}
              {complimentaryLeft > 0 && (
                <p className="text-[11px] text-amber-400 font-bold mt-2">
                  ⚡ Tienes {complimentaryLeft} bebida{complimentaryLeft !== 1 ? 's' : ''} de cortesía por asignar. Usa el botón <span className="text-[#C659A2]">☕ Cortesía</span> para marcarlas.
                </p>
              )}
            </div>

            {/* Ítems del Menú */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
              {Object.entries(menuGrouped)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([category, subcats]) => (
                  <div key={category}>
                    <h4 className="text-sm font-black text-white mb-3 flex items-center gap-2">
                      <span>{CATEGORY_LABELS[category] || category}</span>
                    </h4>

                    {Object.entries(subcats)
                      .sort(([a], [b]) => (SUBCATEGORY_ORDER[a] ?? 99) - (SUBCATEGORY_ORDER[b] ?? 99))
                      .map(([subcat, items]) => (
                        <div key={subcat} className="mb-4">
                          <p className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">
                            {SUBCATEGORY_LABELS[subcat] || subcat}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                            {items.map((item) => {
                              const isAdding = addingItemId === item.id;
                              // Cuántas veces está en el pedido
                              const countInOrder = currentOrder?.items
                                .filter((oi) => oi.menuItemId === item.id)
                                .reduce((s, oi) => s + oi.quantity, 0) ?? 0;

                              return (
                                <div
                                  key={item.id}
                                  className="bg-white/4 border border-white/8 rounded-2xl p-3.5 hover:border-white/20 hover:bg-white/7 transition group"
                                >
                                  <div className="flex items-start justify-between gap-2 mb-2">
                                    <div className="min-w-0">
                                      <p className="text-xs font-black text-white leading-snug">{item.name}</p>
                                      {item.description && (
                                        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{item.description}</p>
                                      )}
                                    </div>
                                    {countInOrder > 0 && (
                                      <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full bg-[#086CA2]/30 text-[#5ec3f5] border border-[#086CA2]/40">
                                        ×{countInOrder}
                                      </span>
                                    )}
                                  </div>

                                  {/* Botones: Cortesía y Adicional */}
                                  <div className="flex gap-1.5">
                                    <button
                                      onClick={() => handleAddItem(item, true)}
                                      disabled={isAdding || complimentaryLeft === 0 || !currentOrder}
                                      className="flex-1 py-1.5 rounded-xl text-[11px] font-black bg-[#C659A2]/20 text-[#e87fd0] border border-[#C659A2]/30 hover:bg-[#C659A2]/35 disabled:opacity-40 disabled:cursor-not-allowed transition"
                                      title={complimentaryLeft === 0 ? 'Todas las cortesías ya asignadas' : 'Agregar como cortesía'}
                                    >
                                      {isAdding ? '...' : '☕ Cortesía'}
                                    </button>
                                    <button
                                      onClick={() => handleAddItem(item, false)}
                                      disabled={isAdding || !currentOrder}
                                      className="flex-1 py-1.5 rounded-xl text-[11px] font-black bg-white/8 text-slate-300 border border-white/10 hover:bg-white/15 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                                      title="Agregar como pedido adicional"
                                    >
                                      {isAdding ? '...' : '＋ Adicional'}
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
        </div>
      ) : (
        // Estado vacío: ningún grupo seleccionado
        <div className="flex flex-1 items-center justify-center bg-[#0f172a]">
          <div className="text-center space-y-4 px-6">
            <span className="text-6xl block">🧾</span>
            <h2 className="text-lg font-black text-white">Selecciona un Grupo</h2>
            <p className="text-sm text-slate-400 max-w-sm">
              Elige un grupo de la lista de la izquierda para ver y gestionar su pedido de consumos.
            </p>
            {groups.length === 0 && !isLoading && (
              <p className="text-xs text-slate-600 mt-2">
                No hay grupos activos. Los grupos se registran desde{' '}
                <strong className="text-slate-500">Estadías y Tiempo</strong>.
              </p>
            )}
          </div>
        </div>
      )}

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
                onClick={() => setEditingItem(null)}
                className="text-slate-500 hover:text-slate-300 text-lg"
              >
                ✕
              </button>
            </div>

            {/* Cantidad */}
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-2">Cantidad</label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setEditForm((f) => ({ ...f, quantity: Math.max(1, f.quantity - 1) }))}
                  className="h-9 w-9 rounded-xl bg-white/8 text-white font-black hover:bg-white/15 transition"
                >
                  -
                </button>
                <span className="text-xl font-black text-white w-8 text-center">{editForm.quantity}</span>
                <button
                  type="button"
                  onClick={() => setEditForm((f) => ({ ...f, quantity: Math.min(20, f.quantity + 1) }))}
                  className="h-9 w-9 rounded-xl bg-white/8 text-white font-black hover:bg-white/15 transition"
                >
                  +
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
            onClick={onEdit}
            className="p-1.5 rounded-lg bg-white/8 text-slate-400 hover:text-white hover:bg-white/15 transition text-xs"
            title="Editar"
          >
            ✏️
          </button>
          <button
            onClick={onRemove}
            className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/25 transition text-xs"
            title="Eliminar"
          >
            🗑️
          </button>
        </div>
      )}
    </div>
  );
}
