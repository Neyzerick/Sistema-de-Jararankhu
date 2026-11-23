import type { ProductoCocina, Unidades } from './tipos-cocina';

export function porPreparar(item: ProductoCocina): Unidades {
  return {
    regular: Math.max(0, item.quantity - item.upsizeQuantity - item.preparedRegularQuantity),
    upsize: Math.max(0, item.upsizeQuantity - item.preparedUpsizeQuantity),
  };
}
