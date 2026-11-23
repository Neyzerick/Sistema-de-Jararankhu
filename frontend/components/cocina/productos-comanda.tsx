import { Coffee, Utensils } from 'lucide-react';
import type { ProductoCocina } from './tipos-cocina';
import type { PreparacionCocina } from './use-preparacion';
import { FilaProducto } from './fila-producto';

interface Props {
  items: ProductoCocina[];
  cortesia?: boolean;
  isConfirming: boolean;
  preparacion: PreparacionCocina;
}

export function ProductosComanda({ items, cortesia = false, isConfirming, preparacion }: Props) {
  if (items.length === 0) return null;
  const cantidad = items.reduce((suma, item) => suma + item.quantity, 0);
  const Icono = cortesia ? Coffee : Utensils;
  return (
    <div className="pb-2.5 pt-1">
      <div className={`mb-1.5 flex items-center gap-1.5 ${cortesia ? 'text-menu-cortesia' : 'text-menu-adicional'}`}>
        <Icono className="h-3.5 w-3.5" />
        <span className="text-[10px] font-black tracking-wide uppercase">{cortesia ? 'Cortesías' : 'Adicionales'}</span>
        <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${cortesia ? 'bg-menu-cortesia/15' : 'bg-menu-adicional/15'}`}>
          {cantidad} {cantidad === 1 ? 'unid.' : 'unids.'}
        </span>
      </div>
      {items.map(item => (
        <FilaProducto
          key={item.id}
          item={item}
          selection={preparacion.getPreparationSelection(item)}
          isConfirming={isConfirming}
          onSelectionChange={(campo, valor) => preparacion.updatePreparationSelection(item, campo, valor)}
          onToggleSelection={() => preparacion.toggleItemSelection(item)}
        />
      ))}
    </div>
  );
}
