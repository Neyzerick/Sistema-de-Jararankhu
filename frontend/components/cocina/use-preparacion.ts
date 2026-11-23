import { useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { porPreparar } from './preparacion';
import type { ComandaCocina, ProductoCocina, Unidades } from './tipos-cocina';

export type AvisoCocina = { type: 'success' | 'error'; message: string };

function totalSolicitado(item: ProductoCocina): Unidades {
  return { regular: item.quantity - item.upsizeQuantity, upsize: item.upsizeQuantity };
}

export function usePreparacion(
  aplicarProducto: (comanda: ComandaCocina, itemId: string) => void,
  recargar: () => Promise<void>,
  avisar: (aviso: AvisoCocina) => void,
) {
  // Guardar el total que se quiere alcanzar permite reconciliar una confirmación
  // cuya respuesta se perdió con las cantidades que devuelve el siguiente refresco.
  const [objetivos, setObjetivos] = useState<Record<string, Unidades>>({});
  const [confirmando, setConfirmando] = useState<ReadonlySet<string>>(new Set());
  const enCurso = useRef(new Set<string>());

  function getPreparationSelection(item: ProductoCocina) {
    const restantes = porPreparar(item);
    const objetivo = objetivos[item.id];
    return {
      regular: Math.max(0, Math.min((objetivo?.regular ?? 0) - item.preparedRegularQuantity, restantes.regular)),
      upsize: Math.max(0, Math.min((objetivo?.upsize ?? 0) - item.preparedUpsizeQuantity, restantes.upsize)),
    };
  }

  const updatePreparationSelection = (item: ProductoCocina, field: 'regular' | 'upsize', value: number) => {
    const remaining = porPreparar(item);
    const preparadas = field === 'regular' ? item.preparedRegularQuantity : item.preparedUpsizeQuantity;
    setObjetivos((previous) => ({
      ...previous,
      [item.id]: {
        ...(previous[item.id] ?? { regular: 0, upsize: 0 }),
        [field]: preparadas + Math.max(0, Math.min(remaining[field], value)),
      },
    }));
  };

  const toggleItemSelection = (item: ProductoCocina) => {
    const current = getPreparationSelection(item);
    const shouldSelect = current.regular + current.upsize === 0;
    setObjetivos((previous) => ({
      ...previous,
      [item.id]: shouldSelect ? totalSolicitado(item) : { regular: 0, upsize: 0 },
    }));
  };

  const isOrderFullySelected = (order: ComandaCocina) => {
    const pendingUnits = order.items.reduce((sum, item) => {
      const remaining = porPreparar(item);
      return sum + remaining.regular + remaining.upsize;
    }, 0);
    return pendingUnits > 0 && order.items.every((item) => {
      const selected = getPreparationSelection(item);
      const remaining = porPreparar(item);
      return selected.regular === remaining.regular && selected.upsize === remaining.upsize;
    });
  };

  const toggleSelectAll = (order: ComandaCocina) => {
    const selectAll = !isOrderFullySelected(order);
    setObjetivos((previous) => {
      const next = { ...previous };
      order.items.forEach((item) => {
        if (selectAll) next[item.id] = totalSolicitado(item);
        else delete next[item.id];
      });
      return next;
    });
  };

  const getSelectedUnitCount = (order: ComandaCocina) => order.items.reduce(
    (sum, item) => {
      const selected = getPreparationSelection(item);
      return sum + selected.regular + selected.upsize;
    },
    0,
  );

  async function handleConfirmSelected(order: ComandaCocina) {
    const seleccionados = order.items.map(item => ({ item, unidades: getPreparationSelection(item) }))
      .filter(({ unidades }) => unidades.regular + unidades.upsize > 0);
    if (!seleccionados.length || enCurso.current.has(order.id)) return;
    enCurso.current.add(order.id);
    setConfirmando(new Set(enCurso.current));
    let confirmadas = 0;
    try {
      for (const { item, unidades } of seleccionados) {
        const comanda = await apiFetch<ComandaCocina>(`/orders/${order.id}/items/${item.id}/fulfillment`, {
          method: 'PATCH',
          body: JSON.stringify({
            preparedRegularQuantity: item.preparedRegularQuantity + unidades.regular,
            preparedUpsizeQuantity: item.preparedUpsizeQuantity + unidades.upsize,
            deliveredRegularQuantity: item.deliveredRegularQuantity,
            deliveredUpsizeQuantity: item.deliveredUpsizeQuantity,
          }),
        });
        aplicarProducto(comanda, item.id);
        confirmadas += unidades.regular + unidades.upsize;
        setObjetivos(previous => {
          const next = { ...previous };
          delete next[item.id];
          return next;
        });
      }
      avisar({ type: 'success', message: `${confirmadas} unidad${confirmadas !== 1 ? 'es' : ''} lista${confirmadas !== 1 ? 's' : ''} para que Mesero las recoja` });
    } catch (err) {
      const detalle = getErrorMessage(err, 'Error al confirmar la preparación');
      avisar({ type: 'error', message: confirmadas ? `Unidades confirmadas: ${confirmadas}. ${detalle}` : detalle });
    } finally {
      await recargar();
      enCurso.current.delete(order.id);
      setConfirmando(new Set(enCurso.current));
    }
  }

  return { confirmando, getPreparationSelection, updatePreparationSelection, toggleItemSelection,
    isOrderFullySelected, toggleSelectAll, getSelectedUnitCount, handleConfirmSelected };
}

export type PreparacionCocina = ReturnType<typeof usePreparacion>;
