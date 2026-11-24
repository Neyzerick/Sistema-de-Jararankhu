import { ESTILOS_SECCION_MENU } from '@/components/etiqueta-seccion-menu';
import type { SeccionMenu } from '@/lib/catalogo';
import type { ProductoCocina } from './tipos-cocina';
import type { PreparacionCocina } from './use-preparacion';
import { FilaProducto } from './fila-producto';

interface PropiedadesProductosComanda {
  elementos: ProductoCocina[];
  seccion: SeccionMenu;
  confirmacionEnCurso: boolean;
  preparacion: PreparacionCocina;
}

const etiquetas = { CORTESIA: 'Cortesías', ADICIONAL: 'Adicionales', YAPA: 'Yapitas' } satisfies Record<SeccionMenu, string>;

export function ProductosComanda({ elementos, seccion, confirmacionEnCurso, preparacion }: PropiedadesProductosComanda) {
  if (elementos.length === 0) return null;
  const cantidad = elementos.reduce((suma, elemento) => suma + elemento.quantity, 0);
  const { Icono, tono } = ESTILOS_SECCION_MENU[seccion];
  return (
    <div className="pb-2.5 pt-1">
      <div className={`mb-1.5 flex w-fit items-center gap-1.5 rounded-lg border px-2 py-1 ${tono}`}>
        <Icono className="h-3.5 w-3.5" />
        <span className="text-[10px] font-black tracking-wide uppercase">{etiquetas[seccion]}</span>
        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold">
          {cantidad} {cantidad === 1 ? 'unid.' : 'unids.'}
        </span>
      </div>
      {elementos.map(elemento => (
        <FilaProducto
          key={elemento.id}
          elemento={elemento}
          seleccion={preparacion.obtenerSeleccionPreparacion(elemento)}
          confirmacionEnCurso={confirmacionEnCurso}
          alCambiarSeleccion={(campo, valor) => preparacion.actualizarSeleccionPreparacion(elemento, campo, valor)}
          alAlternarSeleccion={() => preparacion.alternarSeleccionProducto(elemento)}
        />
      ))}
    </div>
  );
}
