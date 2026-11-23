import { SECCION_MENU } from '@/components/etiqueta-seccion-menu';
import type { MenuSection } from '@/lib/catalogo';
import type { ProductoCocina } from './tipos-cocina';
import type { PreparacionCocina } from './use-preparacion';
import { FilaProducto } from './fila-producto';

interface Props {
  items: ProductoCocina[];
  section: MenuSection;
  isConfirming: boolean;
  preparacion: PreparacionCocina;
}

const labels = { CORTESIA: 'Cortesías', ADICIONAL: 'Adicionales', YAPA: 'Yapitas' } satisfies Record<MenuSection, string>;

export function ProductosComanda({ items, section, isConfirming, preparacion }: Props) {
  if (items.length === 0) return null;
  const cantidad = items.reduce((suma, item) => suma + item.quantity, 0);
  const { Icon: Icono, tone } = SECCION_MENU[section];
  return (
    <div className="pb-2.5 pt-1">
      <div className={`mb-1.5 flex w-fit items-center gap-1.5 rounded-lg border px-2 py-1 ${tone}`}>
        <Icono className="h-3.5 w-3.5" />
        <span className="text-[10px] font-black tracking-wide uppercase">{labels[section]}</span>
        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold">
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
