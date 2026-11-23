import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import type { ComandaCocina } from './tipos-cocina';
import { usePreparacion, type AvisoCocina } from './use-preparacion';

export function useCocina() {
  const [orders, setOrders] = useState<ComandaCocina[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [feedback, setFeedback] = useState<AvisoCocina | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(0);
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

  const pedidosAnteriores = useRef<Set<string>>(new Set());

  // Temporizador en vivo (cada segundo)
  useEffect(() => {
    const t = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const ultimaCarga = useRef(0);
  const loadOrders = useCallback(async (silent = false) => {
    const carga = ultimaCarga.current + 1;
    ultimaCarga.current = carga;
    try {
      if (!silent) setIsRefreshing(true);
      const data = await apiFetch<ComandaCocina[]>('/orders/kitchen');
      // Defensa adicional de interfaz: Cocina solo puede mostrar pedidos que
      // tengan una fecha real de envío, aunque una respuesta vieja llegue aquí.
      if (carga !== ultimaCarga.current) return;
      const sentOrders = data.filter((order) => Boolean(order.sentAt));
      setOrders(sentOrders);

      // Notificación de sonido si llegaron nuevos pedidos
      if (silent && soundEnabled && sentOrders.some(order => !pedidosAnteriores.current.has(order.id))) {
        try {
          const audio = new Audio('/sounds/aviso-cocina.wav');
          audio.volume = 0.6;
          audio.play().catch(() => { });
        } catch { }
      }
      pedidosAnteriores.current = new Set(sentOrders.map(order => order.id));
    } catch (err) {
      if (!silent && carga === ultimaCarga.current) setFeedback({ type: 'error', message: getErrorMessage(err, 'Error al cargar pedidos') });
    } finally {
      if (carga === ultimaCarga.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [soundEnabled]);

  useEffect(() => {
    void loadOrders();
    const interval = setInterval(() => void loadOrders(true), 10000);
    return () => {
      clearInterval(interval);
      ultimaCarga.current++;
    };
  }, [loadOrders]);

  // Limpiar feedback
  useEffect(() => {
    if (feedback) {
      const t = setTimeout(() => setFeedback(null), 3500);
      return () => clearTimeout(t);
    }
  }, [feedback]);

  function aplicarProducto(comanda: ComandaCocina, id: string) {
    ultimaCarga.current++;
    const confirmado = comanda.items.find(item => item.id === id);
    if (!confirmado) return;
    setOrders(prev => prev.map(pedido => pedido.id === comanda.id ? {
      ...pedido, status: comanda.status,
      items: pedido.items.map(item => item.id === id ? confirmado : item),
    } : pedido));
  }

  const preparacion = usePreparacion(aplicarProducto, () => loadOrders(true), setFeedback);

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

  const groupedByStay = filteredOrders.reduce<Record<string, ComandaCocina[]>>((grupos, pedido) => {
    (grupos[pedido.stayId] ??= []).push(pedido);
    return grupos;
  }, {});

  return { isLoading, isRefreshing, soundEnabled, setSoundEnabled, loadOrders, feedback, currentTime,
    filterTab, setFilterTab, stats, groupedByStay, collapsedGroupIds, toggleGroupCollapse,
    expandAllGroups, collapseAllGroups, preparacion };
}

export type EstadoCocina = ReturnType<typeof useCocina>;
