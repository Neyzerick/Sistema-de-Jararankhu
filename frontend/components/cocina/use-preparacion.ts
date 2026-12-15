import { useRef, useState } from 'react';
import { consultarApi } from '@/lib/cliente-api';
import { obtenerMensajeError } from '@/lib/errores';
import { porPreparar } from './preparacion';
import type { ComandaCocina, ProductoCocina, Unidades } from './tipos-cocina';

export type AvisoCocina = { tipo: 'success' | 'error'; mensaje: string };

function totalSolicitado(elemento: ProductoCocina): Unidades {
  return { regular: elemento.quantity - elemento.upsizeQuantity, upsize: elemento.upsizeQuantity };
}

export function usePreparacion(
  aplicarProducto: (comanda: ComandaCocina, idElemento: string) => void,
  recargar: () => Promise<void>,
  avisar: (aviso: AvisoCocina) => void,
) {
  // Guardar el total que se quiere alcanzar permite reconciliar una confirmación
  // cuya respuesta se perdió con las cantidades que devuelve el siguiente refresco.
  const [objetivos, establecerObjetivos] = useState<Record<string, Unidades>>({});
  const [confirmando, establecerConfirmando] = useState<ReadonlySet<string>>(new Set());
  const enCurso = useRef(new Set<string>());

  function obtenerSeleccionPreparacion(elemento: ProductoCocina) {
    // El tablero se refresca mientras el cocinero selecciona. Restamos lo que
    // ya confirmó el servidor para mostrar solo las unidades que aún puede añadir.
    const restantes = porPreparar(elemento);
    const objetivo = objetivos[elemento.id];
    return {
      regular: Math.max(0, Math.min((objetivo?.regular ?? 0) - elemento.preparedRegularQuantity, restantes.regular)),
      upsize: Math.max(0, Math.min((objetivo?.upsize ?? 0) - elemento.preparedUpsizeQuantity, restantes.upsize)),
    };
  }

  const actualizarSeleccionPreparacion = (elemento: ProductoCocina, campo: 'regular' | 'upsize', valor: number) => {
    const restante = porPreparar(elemento);
    const preparadas = campo === 'regular' ? elemento.preparedRegularQuantity : elemento.preparedUpsizeQuantity;
    establecerObjetivos((anterior) => ({
      ...anterior,
      [elemento.id]: {
        ...(anterior[elemento.id] ?? { regular: 0, upsize: 0 }),
        [campo]: preparadas + Math.max(0, Math.min(restante[campo], valor)),
      },
    }));
  };

  const alternarSeleccionProducto = (elemento: ProductoCocina) => {
    const actual = obtenerSeleccionPreparacion(elemento);
    const debeSeleccionar = actual.regular + actual.upsize === 0;
    establecerObjetivos((anterior) => ({
      ...anterior,
      [elemento.id]: debeSeleccionar ? totalSolicitado(elemento) : { regular: 0, upsize: 0 },
    }));
  };

  const comandaSeleccionadaCompleta = (pedido: ComandaCocina) => {
    const unidadesPendientes = pedido.items.reduce((suma, elemento) => {
      const restante = porPreparar(elemento);
      return suma + restante.regular + restante.upsize;
    }, 0);
    return unidadesPendientes > 0 && pedido.items.every((elemento) => {
      const seleccionado = obtenerSeleccionPreparacion(elemento);
      const restante = porPreparar(elemento);
      return seleccionado.regular === restante.regular && seleccionado.upsize === restante.upsize;
    });
  };

  const alternarSeleccionCompleta = (pedido: ComandaCocina) => {
    const seleccionarTodos = !comandaSeleccionadaCompleta(pedido);
    establecerObjetivos((anterior) => {
      const siguiente = { ...anterior };
      pedido.items.forEach((elemento) => {
        if (seleccionarTodos) siguiente[elemento.id] = totalSolicitado(elemento);
        else delete siguiente[elemento.id];
      });
      return siguiente;
    });
  };

  const contarUnidadesSeleccionadas = (pedido: ComandaCocina) => pedido.items.reduce(
    (suma, elemento) => {
      const seleccionado = obtenerSeleccionPreparacion(elemento);
      return suma + seleccionado.regular + seleccionado.upsize;
    },
    0,
  );

  // Al confirmar, cada producto envía las cantidades normales y agrandadas que se prepararon.
  async function confirmarSeleccion(pedido: ComandaCocina) {
    const seleccionados = pedido.items.map(elemento => ({ item: elemento, unidades: obtenerSeleccionPreparacion(elemento) }))
      .filter(({ unidades }) => unidades.regular + unidades.upsize > 0);
    if (!seleccionados.length || enCurso.current.has(pedido.id)) return;
    enCurso.current.add(pedido.id);
    establecerConfirmando(new Set(enCurso.current));
    let confirmadas = 0;
    try {
      // Cada petición confirma un producto. Si falla una posterior, el refresco
      // recupera lo ya guardado y permite reintentar la selección pendiente.
      for (const { item: elemento, unidades } of seleccionados) {
        const comanda = await consultarApi<ComandaCocina>(`/orders/${pedido.id}/items/${elemento.id}/fulfillment`, {
          method: 'PATCH',
          body: JSON.stringify({
            preparedRegularQuantity: elemento.preparedRegularQuantity + unidades.regular,
            preparedUpsizeQuantity: elemento.preparedUpsizeQuantity + unidades.upsize,
            deliveredRegularQuantity: elemento.deliveredRegularQuantity,
            deliveredUpsizeQuantity: elemento.deliveredUpsizeQuantity,
          }),
        });
        aplicarProducto(comanda, elemento.id);
        confirmadas += unidades.regular + unidades.upsize;
        establecerObjetivos(anterior => {
          const siguiente = { ...anterior };
          delete siguiente[elemento.id];
          return siguiente;
        });
      }
      avisar({ tipo: 'success', mensaje: `${confirmadas} unidad${confirmadas !== 1 ? 'es' : ''} lista${confirmadas !== 1 ? 's' : ''} para que Mesero las recoja` });
    } catch (errorCapturado) {
      const detalle = obtenerMensajeError(errorCapturado, 'Error al confirmar la preparación');
      avisar({ tipo: 'error', mensaje: confirmadas ? `Unidades confirmadas: ${confirmadas}. ${detalle}` : detalle });
    } finally {
      await recargar();
      enCurso.current.delete(pedido.id);
      establecerConfirmando(new Set(enCurso.current));
    }
  }

  return { confirmando, obtenerSeleccionPreparacion, actualizarSeleccionPreparacion, alternarSeleccionProducto,
    comandaSeleccionadaCompleta, alternarSeleccionCompleta, contarUnidadesSeleccionadas, confirmarSeleccion };
}

export type PreparacionCocina = ReturnType<typeof usePreparacion>;
