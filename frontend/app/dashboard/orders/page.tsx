'use client';

import { PanelCatalogo } from '@/components/pedidos/panel-catalogo';
import { PanelGrupos } from '@/components/pedidos/panel-grupos';
import { ModalEditarProducto } from '@/components/pedidos/modal-editar-producto';
import { getGroupLabel } from '@/lib/hora-estadia';
import { usePedidos } from '@/components/pedidos/use-pedidos';

export default function OrdersPage() {
  const pedidos = usePedidos();
  const { mobilePane, setMobilePane, selectedGroup, editingItem } = pedidos;
  const navBtn = (active: boolean) =>
    `flex-1 rounded-xl py-2 text-[11px] font-black transition ${active ? 'bg-[#086CA2] text-white shadow-sm' : 'bg-white/5 text-slate-400 hover:bg-white/10'
    }`;

  return (
    <div className="flex h-full flex-col gap-1 overflow-hidden lg:flex-row lg:gap-0">

      {/* Navegación por paneles (solo móvil/tableta: 2 secciones) */}
      <div className="flex shrink-0 gap-1.5 rounded-2xl border border-white/8 bg-white/4 p-1.5 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('groups')}
          className={navBtn(mobilePane === 'groups')}
        >
          Grupos y Pedidos {selectedGroup ? `(${getGroupLabel(selectedGroup)})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('menu')}
          className={navBtn(mobilePane === 'menu')}
        >
          Menú de Bebidas
        </button>
      </div>

      <PanelCatalogo pedidos={pedidos} />
      <PanelGrupos pedidos={pedidos} />
      {editingItem && (
        <ModalEditarProducto
          key={editingItem.id}
          item={editingItem}
          cortesiasDisponibles={pedidos.complimentaryLeft}
          onClose={() => pedidos.setEditingItemId(null)}
          onSave={pedidos.handleSaveEdit}
        />
      )}
    </div>
  );
}
