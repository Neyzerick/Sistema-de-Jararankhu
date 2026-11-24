'use client';

import { PanelCatalogo } from '@/components/pedidos/panel-catalogo';
import { PanelGrupos } from '@/components/pedidos/panel-grupos';
import { ModalEditarProducto } from '@/components/pedidos/modal-editar-producto';
import { obtenerEtiquetaGrupo } from '@/lib/hora-estadia';
import { usePedidos } from '@/components/pedidos/use-pedidos';

export default function PaginaPedidos() {
  // El catálogo, los grupos y el editor comparten el estado de pedidos mediante este hook.
  const pedidos = usePedidos();
  const { panelMovil, establecerPanelMovil: establecerMovilPanel, grupoSeleccionado, productoEnEdicion: productoEditado } = pedidos;
  const estiloBotonNavegacion = (activo: boolean) =>
    `flex-1 rounded-xl py-2 text-[11px] font-black transition ${activo ? 'bg-[#086CA2] text-white shadow-sm' : 'bg-white/5 text-slate-400 hover:bg-white/10'
    }`;

  return (
    <div className="flex h-full flex-col gap-1 overflow-hidden lg:flex-row lg:gap-0">

      {/* Navegación por paneles (solo móvil/tableta: 2 secciones) */}
      <div className="flex shrink-0 gap-1.5 rounded-2xl border border-white/8 bg-white/4 p-1.5 lg:hidden">
        <button
          type="button"
          onClick={() => establecerMovilPanel('groups')}
          className={estiloBotonNavegacion(panelMovil === 'groups')}
        >
          Grupos y Pedidos {grupoSeleccionado ? `(${obtenerEtiquetaGrupo(grupoSeleccionado)})` : ''}
        </button>
        <button
          type="button"
          onClick={() => establecerMovilPanel('menu')}
          className={estiloBotonNavegacion(panelMovil === 'menu')}
        >
          Menú de Bebidas
        </button>
      </div>

      <PanelCatalogo pedidos={pedidos} />
      <PanelGrupos pedidos={pedidos} />
      {productoEditado && (
        <ModalEditarProducto
          key={productoEditado.id}
          elemento={productoEditado}
          cortesiasDisponibles={pedidos.cortesiasRestantes}
          alCerrar={() => pedidos.establecerProductoEnEdicion(null)}
          alGuardar={pedidos.guardarEdicion}
        />
      )}
    </div>
  );
}
