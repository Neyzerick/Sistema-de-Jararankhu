import type { ProductoCocina, Unidades } from './tipos-cocina';

export function porPreparar(elemento: ProductoCocina): Unidades {
  return {
    regular: Math.max(0, elemento.quantity - elemento.upsizeQuantity - elemento.preparedRegularQuantity),
    upsize: Math.max(0, elemento.upsizeQuantity - elemento.preparedUpsizeQuantity),
  };
}
