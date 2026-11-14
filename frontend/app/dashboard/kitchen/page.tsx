'use client';

import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock3,
  Coffee,
  CheckSquare,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Users,
  Volume2,
  VolumeX,
  Utensils,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';

// ─────────────────────────────────────────────────────────────────────────────
// TIPOS
// ─────────────────────────────────────────────────────────────────────────────

interface MenuItemData {
  id: number;
  name: string;
  category: string;
  subcategory?: string;
  isComplimentary: boolean;
}

interface OrderItemData {
  id: string;
  orderId: string;
  menuItemId: number;
  quantity: number;
  upsizeQuantity: number;
  preparedRegularQuantity: number;
  preparedUpsizeQuantity: number;
  deliveredRegularQuantity: number;
  deliveredUpsizeQuantity: number;
  notes?: string;
  isComplimentary: boolean; // fuente de verdad: cortesía vs adicional
  status: 'PENDIENTE' | 'EN_PREPARACION' | 'LISTO' | 'ENTREGADO' | 'CANCELADO';
  menuItem: MenuItemData;
}

interface KitchenOrder {
  id: string;
  stayId: string;
  batchNumber: number;
  sentAt: string; // ISO datetime — base del temporizador de este envío
  status: 'PENDIENTE' | 'EN_PREPARACION' | 'LISTO' | 'ENTREGADO' | 'CANCELADO';
  notes?: string;
  createdAt: string;
  updatedAt: string;
  stay: {
    id: string;
    clientName: string;
    peopleCount: number;
    requestedHours: number;
    startTime: string;
    status: string;
    notes?: string;
    user?: { id: string; username: string };
  };
  user: { id: string; username: string };
  items: OrderItemData[];
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function formatElapsed(sentAt: string, now: number): string {
  const diff = Math.max(0, now - new Date(sentAt).getTime());
  const totalSecs = Math.floor(diff / 1000);
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function formatTime(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  } catch {
    return '--:--';
  }
}

function getElapsedColor(sentAt: string, now: number): string {
  const mins = (now - new Date(sentAt).getTime()) / 60000;
  if (mins < 5) return 'text-emerald-400';
  if (mins < 10) return 'text-yellow-400';
  if (mins < 15) return 'text-orange-400';
  return 'text-rose-400';
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  EN_PREPARACION: { label: 'En preparación', cls: 'bg-sky-500/15 text-sky-300 border border-sky-500/30' },
  LISTO: { label: 'Listo ✓', cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35' },
  ENTREGADO: { label: 'Entregado', cls: 'bg-white/8 text-slate-400 border border-white/10' },
  CANCELADO: { label: 'Cancelado', cls: 'bg-rose-500/15 text-rose-400 border border-rose-500/30' },
  PENDIENTE: { label: 'Pendiente', cls: 'bg-yellow-500/15 text-yellow-300 border border-yellow-500/30' },
};

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENTE PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────

export default function KitchenDashboardPage() {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(0);

  // Selección local: las cantidades no llegan a Mesero hasta confirmar el
  // conjunto seleccionado del pedido.
  const [preparationSelections, setPreparationSelections] = useState<Record<string, {
    regular: number;
    upsize: number;
  }>>({});

  // IDs de órdenes que están siendo procesadas (confirmar)
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);

  // Filtro por estado
  const [filterTab, setFilterTab] = useState<'ALL' | 'EN_PREPARACION' | 'LISTO'>('ALL');

  // Grupos colapsados (por defecto todos expandidos para ver los pedidos que llegan)
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<string>>(new Set());

  const toggleGroupCollapse = (stayId: string) => {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(stayId)) next.delete(stayId);
      else next.add(stayId);
      return next;
    });
  };

  const expandAllGroups = () => setCollapsedGroupIds(new Set());
  const collapseAllGroups = () => {
    const allIds = new Set(filteredOrders.map((o) => o.stayId));
    setCollapsedGroupIds(allIds);
  };

  const prevOrderCountRef = useRef(0);

  // Temporizador en vivo (cada segundo)
  useEffect(() => {
    const t = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // ─── CARGA DE DATOS ────────────────────────────────────────────────────────

  const loadOrders = useCallback(async (silent = false) => {
    try {
      if (!silent) setIsRefreshing(true);
      const data = await apiFetch<KitchenOrder[]>('/orders/kitchen');
      // Defensa adicional de interfaz: Cocina solo puede mostrar pedidos que
      // tengan una fecha real de envío, aunque una respuesta vieja llegue aquí.
      const sentOrders = data.filter((order) => Boolean(order.sentAt));
      setOrders(sentOrders);

      // Notificación de sonido si llegaron nuevos pedidos
      if (silent && sentOrders.length > prevOrderCountRef.current && soundEnabled) {
        try {
          const audio = new Audio('/sounds/notification.mp3');
          audio.volume = 0.6;
          audio.play().catch(() => { });
        } catch { }
      }
      prevOrderCountRef.current = sentOrders.length;
    } catch (err) {
      if (!silent) setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al cargar pedidos') });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [soundEnabled]);

  useEffect(() => {
    loadOrders(false);
  }, [loadOrders]);

  // Auto-refresh cada 10 segundos
  useEffect(() => {
    const interval = setInterval(() => loadOrders(true), 10000);
    return () => clearInterval(interval);
  }, [loadOrders]);

  // Limpiar feedback
  useEffect(() => {
    if (feedback) {
      const t = setTimeout(() => setFeedback(null), 3500);
      return () => clearTimeout(t);
    }
  }, [feedback]);

  // ─── PREPARACIÓN PARCIAL ───────────────────────────────────────────────────

  const getPreparationSelection = (item: OrderItemData) =>
    preparationSelections[item.id] ?? {
      regular: 0,
      upsize: 0,
    };

  const getRemainingPreparation = (item: OrderItemData) => ({
    regular: Math.max(0, item.quantity - item.upsizeQuantity - item.preparedRegularQuantity),
    upsize: Math.max(0, item.upsizeQuantity - item.preparedUpsizeQuantity),
  });

  const updatePreparationSelection = (item: OrderItemData, field: 'regular' | 'upsize', value: number) => {
    const remaining = getRemainingPreparation(item);
    setPreparationSelections((previous) => ({
      ...previous,
      [item.id]: {
        ...(previous[item.id] ?? { regular: 0, upsize: 0 }),
        [field]: Math.max(0, Math.min(remaining[field], value)),
      },
    }));
  };

  const toggleItemSelection = (item: OrderItemData) => {
    const remaining = getRemainingPreparation(item);
    const current = getPreparationSelection(item);
    const shouldSelect = current.regular + current.upsize === 0;
    setPreparationSelections((previous) => ({
      ...previous,
      [item.id]: shouldSelect ? remaining : { regular: 0, upsize: 0 },
    }));
  };

  const isOrderFullySelected = (order: KitchenOrder) => {
    const pendingUnits = order.items.reduce((sum, item) => {
      const remaining = getRemainingPreparation(item);
      return sum + remaining.regular + remaining.upsize;
    }, 0);
    return pendingUnits > 0 && order.items.every((item) => {
      const selected = getPreparationSelection(item);
      const remaining = getRemainingPreparation(item);
      return selected.regular === remaining.regular && selected.upsize === remaining.upsize;
    });
  };

  const toggleSelectAll = (order: KitchenOrder) => {
    const selectAll = !isOrderFullySelected(order);
    setPreparationSelections((previous) => {
      const next = { ...previous };
      order.items.forEach((item) => {
        const remaining = getRemainingPreparation(item);
        next[item.id] = selectAll ? remaining : { regular: 0, upsize: 0 };
      });
      return next;
    });
  };

  const getSelectedUnitCount = (order: KitchenOrder) => order.items.reduce(
    (sum, item) => {
      const selected = getPreparationSelection(item);
      return sum + selected.regular + selected.upsize;
    },
    0,
  );

  const handleConfirmSelected = async (order: KitchenOrder) => {
    const selectedItems = order.items
      .map((item) => ({ item, selected: getPreparationSelection(item) }))
      .filter(({ selected }) => selected.regular > 0 || selected.upsize > 0);
    const selectedUnits = selectedItems.reduce(
      (sum, { selected }) => sum + selected.regular + selected.upsize,
      0,
    );
    if (selectedUnits === 0) return;

    setConfirmingOrderId(order.id);
    try {
      await Promise.all(selectedItems.map(({ item, selected }) =>
        apiFetch(`/orders/${order.id}/items/${item.id}/fulfillment`, {
          method: 'PATCH',
          body: JSON.stringify({
            preparedRegularQuantity: item.preparedRegularQuantity + selected.regular,
            preparedUpsizeQuantity: item.preparedUpsizeQuantity + selected.upsize,
            deliveredRegularQuantity: item.deliveredRegularQuantity,
            deliveredUpsizeQuantity: item.deliveredUpsizeQuantity,
          }),
        }),
      ));
      setPreparationSelections((previous) => {
        const next = { ...previous };
        selectedItems.forEach(({ item }) => delete next[item.id]);
        return next;
      });
      setFeedback({ type: 'success', message: `✓ ${selectedUnits} unidad${selectedUnits !== 1 ? 'es' : ''} lista${selectedUnits !== 1 ? 's' : ''} para que Mesero las recoja` });
      await loadOrders(true);
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al confirmar la preparación') });
    } finally {
      setConfirmingOrderId(null);
    }
  };

  // ─── FILTRADO Y AGRUPAR POR ESTADÍA ────────────────────────────────────────

  // Al chef solo le aparecen los ítems que NO han sido entregados; los ya entregados desaparecen de su comanda
  const activeKitchenOrders = useMemo(() => {
    return orders
      .map((o) => ({
        ...o,
        items: o.items.filter((i) => i.status !== 'ENTREGADO' && i.status !== 'CANCELADO'),
      }))
      .filter((o) => o.items.length > 0);
  }, [orders]);

  const filteredOrders = activeKitchenOrders.filter((o) => {
    const hasPendingItems = o.items.some((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE');
    const isBatchReady = o.status === 'LISTO' || !hasPendingItems;
    if (filterTab === 'EN_PREPARACION') return hasPendingItems;
    if (filterTab === 'LISTO') return isBatchReady;
    return true;
  });

  const stats = useMemo(() => {
    const inPrep = activeKitchenOrders.filter((o) => o.items.some((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE')).length;
    const ready = activeKitchenOrders.filter((o) => o.status === 'LISTO' || !o.items.some((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE')).length;
    return { inPrep, ready, total: activeKitchenOrders.length };
  }, [activeKitchenOrders]);

  const groupedByStay = useMemo(() => {
    return filteredOrders.reduce<Record<string, KitchenOrder[]>>((acc, order) => {
      const key = order.stayId;
      if (!acc[key]) acc[key] = [];
      acc[key].push(order);
      return acc;
    }, {});
  }, [filteredOrders]);

  // ─── LOADING ───────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <ChefHat className="h-10 w-10 animate-pulse text-[#C659A2]" />
          <p className="text-sm text-slate-400">Cargando cocina…</p>
        </div>
      </div>
    );
  }

  // ─── RENDER ────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 sm:p-6">

      {/* ── HEADER ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#C659A2] to-[#7c5cff]">
            <ChefHat className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">Cocina</h1>
            <p className="text-xs text-slate-400">
              {activeKitchenOrders.length === 0
                ? 'Sin pedidos pendientes'
                : `${activeKitchenOrders.length} pedido(s) activo(s)`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Toggle sonido */}
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            title={soundEnabled ? 'Silenciar notificaciones' : 'Activar notificaciones'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {/* Refrescar */}
          <button
            type="button"
            onClick={() => loadOrders(false)}
            disabled={isRefreshing}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      {/* ── TABS DE FILTRO RÁPIDO Y CONTROL DE GRUPOS ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterTab('ALL')}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${filterTab === 'ALL'
              ? 'bg-gradient-to-r from-[#C659A2] to-[#7c5cff] text-white shadow'
              : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
              }`}
          >
            <span>Todos en Cocina</span>
            <span className="rounded-full bg-black/25 px-1.5 py-0.2 text-[10px] font-black">
              {stats.total}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('EN_PREPARACION')}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${filterTab === 'EN_PREPARACION'
              ? 'bg-sky-600 text-white shadow'
              : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
              }`}
          >
            <Utensils className="h-3 w-3" />
            <span>Por Preparar</span>
            <span className="rounded-full bg-black/25 px-1.5 py-0.2 text-[10px] font-black">
              {stats.inPrep}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('LISTO')}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${filterTab === 'LISTO'
              ? 'bg-emerald-600 text-white shadow'
              : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
              }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            <span>Listos / Por Recoger</span>
            <span className="rounded-full bg-black/25 px-1.5 py-0.2 text-[10px] font-black">
              {stats.ready}
            </span>
          </button>
        </div>

        {/* Controles de expansión de grupos */}
        {Object.keys(groupedByStay).length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={expandAllGroups}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:bg-white/8 hover:text-white transition"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Desplegar todos</span>
            </button>
            <span className="text-slate-700">|</span>
            <button
              type="button"
              onClick={collapseAllGroups}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:bg-white/8 hover:text-white transition"
            >
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Plegar todos</span>
            </button>
          </div>
        )}
      </div>

      {/* ── FEEDBACK ── */}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${feedback.type === 'success'
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
        >
          {feedback.message}
        </div>
      )}

      {/* ── EMPTY STATE ── */}
      {activeKitchenOrders.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-20">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 border border-white/8">
            <Sparkles className="h-8 w-8 text-slate-500" />
          </div>
          <div className="text-center">
            <p className="font-bold text-white">¡Todo al día!</p>
            <p className="mt-1 text-sm text-slate-500">No hay pedidos pendientes en cocina.</p>
          </div>
        </div>
      )}

      {/* ── GRID DE GRUPOS (3 COLUMNAS) ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
        {(Object.entries(groupedByStay) as [string, KitchenOrder[]][]).map(([stayId, stayOrders]) => {
          const stay = stayOrders[0].stay;
          const isCollapsed = collapsedGroupIds.has(stayId);
          const isGroupAllReady = stayOrders.every(
            (o) =>
              o.status === 'LISTO' ||
              o.items.every((i) => ['LISTO', 'ENTREGADO', 'CANCELADO'].includes(i.status)),
          );
          const totalItemsInGroup = stayOrders
            .flatMap((o) => o.items)
            .reduce((sum, i) => sum + i.quantity, 0);

          return (
            <div
              key={stayId}
              className={`flex flex-col rounded-3xl border shadow-lg overflow-hidden transition-all duration-200 ${isGroupAllReady
                ? 'border-emerald-500/30 bg-[#0c1824]'
                : 'border-white/10 bg-[#0d1628]'
                }`}
            >
              {/* Encabezado del grupo (Clic para desplegar / contraer) */}
              <div
                onClick={() => toggleGroupCollapse(stayId)}
                className="flex items-center justify-between gap-2 p-3 bg-white/[0.04] border-b border-white/8 cursor-pointer select-none hover:bg-white/[0.08] transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${isGroupAllReady
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-[#C659A2]/20 text-[#C659A2]'
                      }`}
                  >
                    <Users className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-sm text-white truncate">
                        {stay.clientName || 'Grupo sin nombre'}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                        {stay.peopleCount} {stay.peopleCount === 1 ? 'persona' : 'personas'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Ingreso {formatTime(stay.startTime)} ·{' '}
                      <span className="font-bold text-slate-300">
                        {stayOrders.length} {stayOrders.length === 1 ? 'pedido' : 'pedidos'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isGroupAllReady ? (
                    <span className="rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 px-2 py-0.5 text-[9px] font-black uppercase">
                      ✓ Todo listo
                    </span>
                  ) : (
                    <span className="rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/35 px-2 py-0.5 text-[9px] font-black uppercase">
                      En cocina
                    </span>
                  )}
                  <button
                    type="button"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition"
                    title={isCollapsed ? 'Desplegar pedidos' : 'Contraer pedidos'}
                  >
                    {isCollapsed ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronUp className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Pedidos desplegables de esta estadía */}
              {!isCollapsed ? (
                <div className="flex flex-col gap-3 p-3">
                  {stayOrders
                    .sort((a, b) => a.batchNumber - b.batchNumber)
                    .map((order) => {
                      const cortesias = order.items.filter((i) => i.isComplimentary);
                      const adicionales = order.items.filter((i) => !i.isComplimentary);
                      const courtesyUnits = cortesias.reduce((sum, item) => sum + item.quantity, 0);
                      const additionalUnits = adicionales.reduce((sum, item) => sum + item.quantity, 0);
                      const isConfirming = confirmingOrderId === order.id;
                      const elapsedColor = getElapsedColor(order.sentAt, currentTime);
                      const preparedUnitCount = order.items.reduce(
                        (sum, item) => sum + item.preparedRegularQuantity + item.preparedUpsizeQuantity,
                        0,
                      );
                      const totalBatchUnits = order.items.reduce((sum, item) => sum + item.quantity, 0);
                      const isBatchAllReady =
                        order.status === 'LISTO' ||
                        order.items.every((item) =>
                          item.preparedRegularQuantity === item.quantity - item.upsizeQuantity &&
                          item.preparedUpsizeQuantity === item.upsizeQuantity,
                        );
                      const selectedUnits = getSelectedUnitCount(order);
                      const isAllSelected = isOrderFullySelected(order);

                      return (
                        <div
                          key={order.id}
                          className={`rounded-2xl border overflow-hidden transition ${isBatchAllReady
                            ? 'border-emerald-500/40 bg-[#12222a] shadow-[0_0_20px_rgba(16,185,129,0.12)]'
                            : 'border-white/8 bg-[#121a2e]'
                            }`}
                        >
                          {/* Banner de estado completado */}
                          {isBatchAllReady ? (
                            <div className="flex items-center justify-between gap-2 bg-emerald-500/15 border-b border-emerald-500/30 px-3.5 py-2 text-xs font-bold text-emerald-300">
                              <div className="flex items-center gap-1.5">
                                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                                <span className="text-[11px]">✓ ¡Pedido preparado!</span>
                              </div>
                              <span className="text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 px-2 py-0.5 rounded-full border border-emerald-500/35">
                                Listo
                              </span>
                            </div>
                          ) : preparedUnitCount > 0 ? (
                            <div className="flex items-center justify-between bg-sky-500/10 border-b border-sky-500/20 px-3.5 py-1.5 text-[11px] font-bold text-sky-300">
                              <span>{preparedUnitCount}/{totalBatchUnits} unidades preparadas</span>
                              <span className="text-[10px] text-slate-400">({totalBatchUnits - preparedUnitCount} por preparar)</span>
                            </div>
                          ) : null}

                          {/* ─ Cabecera del pedido ─ */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 bg-white/3 px-3.5 py-2.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C659A2]/20 to-[#7c5cff]/20 border border-[#C659A2]/25 px-2 py-0.5">
                                <Package className="h-3 w-3 text-[#C659A2]" />
                                <span className="text-xs font-black text-white">Pedido #{order.batchNumber}</span>
                              </div>

                              {/* Temporizador */}
                              <div className="flex items-center gap-1">
                                <Clock3 className={`h-3.5 w-3.5 ${elapsedColor}`} />
                                <span className={`font-mono text-xs font-bold ${elapsedColor}`}>
                                  {formatElapsed(order.sentAt, currentTime)}
                                </span>
                              </div>

                              <span className="text-[11px] text-slate-500">
                                @<span className="text-slate-300">{order.user.username}</span>
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${STATUS_BADGE[order.status]?.cls ?? ''}`}>
                                {STATUS_BADGE[order.status]?.label ?? order.status}
                              </span>
                              {!isBatchAllReady && (
                                <button
                                  type="button"
                                  onClick={() => toggleSelectAll(order)}
                                  disabled={isConfirming}
                                  className="flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
                                >
                                  {isAllSelected ? <Square className="h-3 w-3" /> : <CheckSquare className="h-3 w-3" />}
                                  {isAllSelected ? 'Deseleccionar todo' : 'Seleccionar todo'}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* ─ Ítems ─ */}
                          <div className="divide-y divide-white/5 px-3.5 py-2">
                            {/* CORTESÍAS */}
                            {cortesias.length > 0 && (
                              <div className="pb-2.5 pt-1">
                                <div className="mb-1.5 flex items-center justify-between">
                                  <div className="flex items-center gap-1.5">
                                    <Coffee className="h-3.5 w-3.5 text-pink-400" />
                                    <span className="text-[10px] font-black tracking-wide text-pink-400 uppercase">
                                      Cortesías
                                    </span>
                                    <span className="rounded-full bg-pink-500/15 px-1.5 py-0.5 text-[9px] font-bold text-pink-400">
                                      {courtesyUnits} {courtesyUnits === 1 ? 'unid.' : 'unids.'}
                                    </span>
                                  </div>
                                </div>

                                {cortesias.map((item) => (
                                  <ItemRow
                                    key={item.id}
                                    item={item}
                                    selection={getPreparationSelection(item)}
                                    isConfirming={isConfirming}
                                    onSelectionChange={(field, value) => updatePreparationSelection(item, field, value)}
                                    onToggleSelection={() => toggleItemSelection(item)}
                                    colorClass="pink"
                                  />
                                ))}
                              </div>
                            )}

                            {/* ADICIONALES */}
                            {adicionales.length > 0 && (
                              <div className="pb-2.5 pt-1">
                                <div className="mb-1.5 flex items-center justify-between">
                                  <div className="flex items-center gap-1.5">
                                    <Utensils className="h-3.5 w-3.5 text-sky-400" />
                                    <span className="text-[10px] font-black tracking-wide text-sky-400 uppercase">
                                      Adicionales
                                    </span>
                                    <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-400">
                                      {additionalUnits} {additionalUnits === 1 ? 'unid.' : 'unids.'}
                                    </span>
                                  </div>
                                </div>

                                {adicionales.map((item) => (
                                  <ItemRow
                                    key={item.id}
                                    item={item}
                                    selection={getPreparationSelection(item)}
                                    isConfirming={isConfirming}
                                    onSelectionChange={(field, value) => updatePreparationSelection(item, field, value)}
                                    onToggleSelection={() => toggleItemSelection(item)}
                                    colorClass="sky"
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          {!isBatchAllReady && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-white/2 px-3.5 py-2.5">
                              <span className="text-[10px] font-semibold text-slate-500">
                                {selectedUnits > 0 ? `${selectedUnits} unidad${selectedUnits !== 1 ? 'es' : ''} seleccionada${selectedUnits !== 1 ? 's' : ''}` : 'Selecciona los productos preparados'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleConfirmSelected(order)}
                                disabled={selectedUnits === 0 || isConfirming}
                                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-3 py-1.5 text-xs font-black text-white shadow-md shadow-[#C659A2]/20 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {isConfirming ? 'Enviando…' : `Enviar seleccionados${selectedUnits > 0 ? ` (${selectedUnits})` : ''}`}
                              </button>
                            </div>
                          )}

                          {/* Notas del pedido */}
                          {order.notes && (
                            <div className="border-t border-white/5 bg-yellow-500/5 px-3.5 py-1.5">
                              <p className="text-[11px] text-yellow-300">
                                <span className="font-bold">Nota:</span> {order.notes}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div
                  onClick={() => toggleGroupCollapse(stayId)}
                  className="p-3 text-center text-xs text-slate-400 hover:text-slate-200 cursor-pointer bg-white/[0.02] border-t border-white/5 transition"
                >
                  <span className="text-[11px] font-semibold">
                    ▼ Ver {stayOrders.length} {stayOrders.length === 1 ? 'pedido' : 'pedidos'} ({totalItemsInGroup} productos)
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENTE: Fila de ítem
// ─────────────────────────────────────────────────────────────────────────────

interface ItemRowProps {
  item: OrderItemData;
  selection: { regular: number; upsize: number };
  isConfirming: boolean;
  onSelectionChange: (field: 'regular' | 'upsize', value: number) => void;
  onToggleSelection: () => void;
  colorClass: 'pink' | 'sky';
}

function SelectionQuantityControl({
  label,
  value,
  remaining,
  isConfirming,
  onChange,
}: {
  label: string;
  value: number;
  remaining: number;
  isConfirming: boolean;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-black/15 px-2 py-1.5">
      <span className="text-[10px] font-bold text-slate-300">{label}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={value <= 0 || isConfirming}
          onClick={(event) => { event.stopPropagation(); onChange(value - 1); }}
          className="flex h-5 w-5 items-center justify-center rounded-md bg-white/8 text-slate-300 transition hover:bg-white/15 disabled:opacity-30"
          aria-label={`Restar ${label.toLowerCase()} seleccionados`}
        >
          <Minus className="h-3 w-3" />
        </button>
        <span className="min-w-9 text-center text-[11px] font-black text-white">{value} / {remaining}</span>
        <button
          type="button"
          disabled={value >= remaining || isConfirming}
          onClick={(event) => { event.stopPropagation(); onChange(value + 1); }}
          className="flex h-5 w-5 items-center justify-center rounded-md bg-white/8 text-slate-300 transition hover:bg-white/15 disabled:opacity-30"
          aria-label={`Sumar ${label.toLowerCase()} seleccionados`}
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

function ItemRow({ item, selection, isConfirming, onSelectionChange, onToggleSelection, colorClass }: ItemRowProps) {
  const selectedBg = colorClass === 'pink'
    ? 'bg-pink-500/10 border-pink-500/25'
    : 'bg-sky-500/10 border-sky-500/25';
  const requestedRegular = item.quantity - item.upsizeQuantity;
  const remainingRegular = Math.max(0, requestedRegular - item.preparedRegularQuantity);
  const remainingUpsize = Math.max(0, item.upsizeQuantity - item.preparedUpsizeQuantity);
  const fullyPrepared = remainingRegular === 0 && remainingUpsize === 0;
  const fullyDelivered =
    item.deliveredRegularQuantity === requestedRegular &&
    item.deliveredUpsizeQuantity === item.upsizeQuantity;
  const selectedUnits = selection.regular + selection.upsize;
  const isRepeatedProduct = item.quantity > 1;

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 mb-1.5 transition ${fullyDelivered
        ? 'border-transparent bg-transparent opacity-50'
        : selectedUnits > 0 ? `border ${selectedBg}` : 'border-transparent bg-white/3'
        }`}
    >
      <div className="min-w-0">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <span className={`min-w-0 break-words text-base font-black ${fullyDelivered ? 'line-through text-slate-500' : 'text-white'}`}>
            {item.menuItem.name}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <span className={`rounded-xl px-2.5 py-1 text-center leading-none ${fullyDelivered || fullyPrepared ? 'bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/40' : colorClass === 'pink' ? 'bg-pink-500/20 text-pink-100 ring-1 ring-pink-400/35' : 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/35'}`}>
              <strong className="text-base font-black">{item.quantity}</strong>
              <span className="ml-1 text-[9px] font-bold uppercase">{item.quantity === 1 ? 'unidad' : 'unidades'}</span></span>
            <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${fullyDelivered ? 'bg-white/8 text-slate-400' : fullyPrepared ? 'bg-emerald-500/15 text-emerald-300' : 'bg-sky-500/15 text-sky-300'}`} title={fullyDelivered ? 'Entregado' : fullyPrepared ? 'Listo' : 'En preparación'} aria-label={fullyDelivered ? 'Entregado' : fullyPrepared ? 'Listo' : 'En preparación'}>{fullyDelivered || fullyPrepared ? <CheckCircle2 className="h-4 w-4" /> : <ChefHat className="h-4 w-4" />}</span>
          </div>
        </div>
        {item.upsizeQuantity > 0 && <p className="text-[11px] font-bold text-[#fcd34d] mt-0.5">{item.upsizeQuantity} agrandado{item.upsizeQuantity !== 1 ? 's' : ''}</p>}
        {item.notes && (
          <p className="text-[11px] text-yellow-400/80 mt-0.5">📝 {item.notes}</p>
        )}
      </div>

      {!fullyDelivered && (
        <div className="mt-2 grid gap-1.5">
          {isRepeatedProduct && remainingRegular > 0 && (
            <SelectionQuantityControl
              label="Normales a enviar"
              value={selection.regular}
              remaining={remainingRegular}
              isConfirming={isConfirming}
              onChange={(next) => onSelectionChange('regular', next)}
            />
          )}
          {isRepeatedProduct && remainingUpsize > 0 && (
            <SelectionQuantityControl
              label="Agrandados a enviar"
              value={selection.upsize}
              remaining={remainingUpsize}
              isConfirming={isConfirming}
              onChange={(next) => onSelectionChange('upsize', next)}
            />
          )}
          {!isRepeatedProduct && !fullyPrepared && (
            <button
              type="button"
              onClick={onToggleSelection}
              disabled={isConfirming}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-black transition ${selectedUnits > 0
                ? 'border-[#C659A2]/50 bg-[#C659A2]/15 text-pink-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
            >
              {selectedUnits > 0 ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
              {selectedUnits > 0 ? 'Seleccionado' : 'Seleccionar listo'}
            </button>
          )}
          {isRepeatedProduct && selectedUnits > 0 && (
            <p className="text-right text-[10px] font-bold text-[#f0abfc]">{selectedUnits} unidad{selectedUnits !== 1 ? 'es' : ''} seleccionada{selectedUnits !== 1 ? 's' : ''}</p>
          )}
        </div>
      )}
    </div>
  );
}
