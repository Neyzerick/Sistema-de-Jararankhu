import { ESTILOS_SECCION_MENU } from '@/components/etiqueta-seccion-menu';
import { agruparProductosMenu, type SeccionMenu } from '@/lib/catalogo';
import { TarjetaAdicional } from './tarjeta-adicional';
import { TarjetaCortesia } from './tarjeta-cortesia';
import type { DatosProductoMenu } from './tipos-pedido';

const pestanas = [
  { id: 'CORTESIA', label: 'Cortesía' },
  { id: 'ADICIONAL', label: 'Adicionales' },
  { id: 'YAPA', label: 'Yapa' },
] as const;

export function PestanasMenu({ seccion, alCambiar, ventaExterna }: {
  seccion: SeccionMenu;
  alCambiar: (seccion: SeccionMenu) => void;
  ventaExterna?: boolean;
}) {
  return (
    <nav aria-label="Secciones del menú" className="flex gap-1 rounded-2xl border border-white/10 bg-white/5 p-1">
      {pestanas.filter(({ id }) => !ventaExterna || id === 'ADICIONAL').map(({ id, label: etiqueta }) => {
        const { Icono: IconoComponente, tono } = ESTILOS_SECCION_MENU[id];
        const activo = seccion === id;
        return (
          <button key={id} type="button" aria-pressed={activo} onClick={() => alCambiar(id)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-1 py-2 text-xs font-bold transition ${activo
              ? `${tono} shadow-sm`
              : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}>
            <IconoComponente className="h-3.5 w-3.5" /> {etiqueta}
          </button>
        );
      })}
    </nav>
  );
}

type PedidoMenu = {
  cantidades: ReadonlyMap<number, number>;
  idProductoEnCarga: number | null;
  grupoSeleccionado: boolean;
  cortesiasDisponibles: number;
  agregarProducto: (elemento: DatosProductoMenu, cortesia: boolean) => void;
  agregarYapa?: (elemento: DatosProductoMenu) => void;
};

export type PantallaMenu = 'movil' | 'escritorio';

export function CuadriculaMenu({ seccion, elementos, pedido, vistaPrevia }: {
  seccion: SeccionMenu;
  elementos: DatosProductoMenu[];
  pedido?: PedidoMenu;
  vistaPrevia?: PantallaMenu;
}) {
  const columnas = vistaPrevia === 'escritorio' ? 'grid-cols-3'
    : vistaPrevia === 'movil' ? 'grid-cols-2' : 'grid-cols-2 xl:grid-cols-3';
  const margenInterno = vistaPrevia === 'escritorio' ? 'px-6' : vistaPrevia === 'movil' ? 'px-4' : 'px-4 sm:px-6';

  if (!elementos.length) return <p className="py-8 text-center text-xs text-slate-400">No se encontraron productos.</p>;

  // El primer producto visible de cada categoría determina su posición en el menú.
  return (
    <div className={`space-y-5 py-4 ${margenInterno}`}>
      {agruparProductosMenu(elementos).map(({ categoria, etiqueta, elementos: productos }) => {
        return (
          <section key={categoria} aria-label={etiqueta}>
            <h4 className="mb-2 border-b border-white/10 pb-1.5 text-sm font-bold text-slate-100">{etiqueta}</h4>
            <div className={`grid gap-3 ${columnas}`}>
              {productos.map((elemento) => {
                const propiedades = {
                  elemento,
                  cantidad: pedido?.cantidades.get(elemento.id) ?? 0,
                  agregando: pedido?.idProductoEnCarga === elemento.id,
                  grupoSeleccionado: pedido?.grupoSeleccionado ?? false,
                };
                return seccion === 'CORTESIA' ? (
                  <TarjetaCortesia key={elemento.id} {...propiedades} cortesiasDisponibles={pedido?.cortesiasDisponibles ?? 0}
                    alAgregar={pedido && (() => pedido.agregarProducto(elemento, true))} />
                ) : (
                  <TarjetaAdicional key={elemento.id} {...propiedades} yapa={seccion === 'YAPA'}
                    vistaPrevia={Boolean(vistaPrevia)}
                    alAgregar={seccion === 'ADICIONAL' && pedido ? () => pedido.agregarProducto(elemento, false)
                      : pedido?.agregarYapa && (() => pedido.agregarYapa?.(elemento))} />
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
