import { SECCION_MENU } from '@/components/etiqueta-seccion-menu';
import { groupMenuProducts, type MenuSection } from '@/lib/catalogo';
import { TarjetaAdicional } from './tarjeta-adicional';
import { TarjetaCortesia } from './tarjeta-cortesia';
import type { MenuItemData } from './tipos-pedido';

const tabs = [
  { id: 'CORTESIA', label: 'Cortesía' },
  { id: 'ADICIONAL', label: 'Adicionales' },
  { id: 'YAPA', label: 'Yapa' },
] as const;

export function PestanasMenu({ section, onChange, externalSale }: {
  section: MenuSection;
  onChange: (section: MenuSection) => void;
  externalSale?: boolean;
}) {
  return (
    <nav aria-label="Secciones del menú" className="flex gap-1 rounded-2xl border border-white/10 bg-white/5 p-1">
      {tabs.filter(({ id }) => !externalSale || id === 'ADICIONAL').map(({ id, label }) => {
        const { Icon, tone } = SECCION_MENU[id];
        const active = section === id;
        return (
          <button key={id} type="button" aria-pressed={active} onClick={() => onChange(id)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-1 py-2 text-xs font-bold transition ${active
              ? `${tone} shadow-sm`
              : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}>
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        );
      })}
    </nav>
  );
}

type PedidoMenu = {
  quantities: ReadonlyMap<number, number>;
  addingItemId: number | null;
  groupSelected: boolean;
  complimentaryLeft: number;
  addItem: (item: MenuItemData, complimentary: boolean) => void;
  addYapa?: (item: MenuItemData) => void;
};

export type PantallaMenu = 'movil' | 'escritorio';

export function CuadriculaMenu({ section, items, order, preview }: {
  section: MenuSection;
  items: MenuItemData[];
  order?: PedidoMenu;
  preview?: PantallaMenu;
}) {
  const columns = preview === 'escritorio' ? 'grid-cols-3'
    : preview === 'movil' ? 'grid-cols-2' : 'grid-cols-2 xl:grid-cols-3';
  const padding = preview === 'escritorio' ? 'px-6' : preview === 'movil' ? 'px-4' : 'px-4 sm:px-6';

  if (!items.length) return <p className="py-8 text-center text-xs text-slate-400">No se encontraron productos.</p>;

  // El primer producto visible de cada categoría determina su posición en el menú.
  return (
    <div className={`space-y-5 py-4 ${padding}`}>
      {groupMenuProducts(items).map(({ category, label, items: products }) => {
        return (
          <section key={category} aria-label={label}>
            <h4 className="mb-2 border-b border-white/10 pb-1.5 text-sm font-bold text-slate-100">{label}</h4>
            <div className={`grid gap-3 ${columns}`}>
              {products.map((item) => {
                const props = {
                  item,
                  cantidad: order?.quantities.get(item.id) ?? 0,
                  agregando: order?.addingItemId === item.id,
                  grupoSeleccionado: order?.groupSelected ?? false,
                };
                return section === 'CORTESIA' ? (
                  <TarjetaCortesia key={item.id} {...props} cortesiasDisponibles={order?.complimentaryLeft ?? 0}
                    onAgregar={order && (() => order.addItem(item, true))} />
                ) : (
                  <TarjetaAdicional key={item.id} {...props} yapa={section === 'YAPA'}
                    vistaPrevia={Boolean(preview)}
                    onAgregar={section === 'ADICIONAL' && order ? () => order.addItem(item, false)
                      : order?.addYapa && (() => order.addYapa?.(item))} />
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
