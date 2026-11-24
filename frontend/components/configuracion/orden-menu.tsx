import { useState } from 'react';
import { consultarApi } from '@/lib/cliente-api';
import { agruparPorOrdenDelMenu, SECCIONES_MENU, productosPorSeccion, type SeccionMenu } from '@/lib/catalogo';
import { obtenerMensajeError } from '@/lib/errores';
import type { ProductoCatalogo } from './editor-producto';
import { ListaOrdenMenu, type GrupoOrdenMenu } from './lista-orden-menu';
import { VistaPreviaMenu } from './vista-previa-menu';
import type { PantallaMenu } from '@/components/pedidos/menu-productos';

const paneles = [
  { id: 'orden', label: 'Ordenar' },
  { id: 'vista-previa', label: 'Vista previa' },
] as const;

export type PanelOrdenMenu = 'orden' | 'vista-previa';

export function OrdenMenu({ seccion, productos, panel, alCambiarPanel, pantalla, alCambiarPantalla, alGuardar, alRecargar }: {
  seccion: SeccionMenu;
  productos: ProductoCatalogo[];
  panel: PanelOrdenMenu;
  alCambiarPanel: (panel: PanelOrdenMenu) => void;
  pantalla: PantallaMenu;
  alCambiarPantalla: (pantalla: PantallaMenu) => void;
  alGuardar: (seccion: SeccionMenu, ids: number[]) => void;
  alRecargar: () => Promise<void>;
}) {
  // El borrador ordena localmente la vista previa hasta que el usuario decide guardar.
  const guardado = productosPorSeccion(productos.filter((producto) => !producto.isArchived), seccion);
  const ids = guardado.map((elemento) => elemento.id);
  const gruposGuardados = agruparPorOrdenDelMenu(guardado);
  const [borrador, establecerBorrador] = useState<GrupoOrdenMenu[] | null>(null);
  const [ocupado, establecerOcupado] = useState(false);
  const [mensaje, establecerMensaje] = useState<{ text: string; error?: boolean } | null>(null);
  const grupos = borrador ?? gruposGuardados;
  const visibles = grupos.flatMap(({ elementos }) => elementos);
  const elementosVistaPrevia = visibles.filter((elemento) => elemento.isAvailable);
  const agrupacionGuardada = gruposGuardados.flatMap(({ elementos }) => elementos);
  const modificado = visibles.some((elemento, indice) => elemento.id !== agrupacionGuardada[indice].id);

  // Envía el orden anterior junto al nuevo para que la API detecte cambios concurrentes.
  async function guardar() {
    establecerOcupado(true);
    establecerMensaje(null);
    try {
      const resultado = await consultarApi<{ ids: number[] }>('/settings/catalog/order', {
        method: 'PATCH', body: JSON.stringify({ section: seccion, previousIds: ids, ids: visibles.map((elemento) => elemento.id) }),
      });
      alGuardar(seccion, resultado.ids);
      establecerBorrador(null);
      establecerMensaje({ text: 'Orden guardado' });
    } catch (error) {
      establecerMensaje({ text: obtenerMensajeError(error, 'No se pudo guardar el orden'), error: true });
    } finally {
      establecerOcupado(false);
    }
  }

  return (
    <section aria-label={`Orden de ${SECCIONES_MENU[seccion].etiqueta}`}>
      <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#111a2e] p-3">
        <nav aria-label="Paneles de orden del menú" className="flex w-full gap-1 rounded-xl border border-white/10 bg-white/5 p-1 lg:hidden">
          {paneles.map(({ id, label: etiqueta }) => (
            <button key={id} type="button" aria-pressed={panel === id} onClick={() => alCambiarPanel(id)}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold ${panel === id ? 'bg-violet-600 text-white' : 'text-slate-300'}`}>
              {etiqueta}
            </button>
          ))}
        </nav>
        <p className={`text-xs text-slate-300 ${panel === 'orden' ? '' : 'hidden lg:block'}`}>
          Arrastra los productos dentro de su categoría o mueve la categoría completa. También puedes usar las flechas.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={ocupado || !modificado} onClick={() => { establecerBorrador(null); establecerMensaje(null); }}
            className="rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-40">Cancelar</button>
          <button type="button" disabled={ocupado || !modificado} onClick={() => void guardar()}
            className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40">
            {ocupado ? 'Guardando…' : 'Guardar orden'}
          </button>
        </div>
        {mensaje && (
          <div className="flex w-full items-center justify-between gap-2">
            <p role="status" className={`text-xs ${mensaje.error ? 'text-rose-300' : 'text-emerald-300'}`}>{mensaje.text}</p>
            {mensaje.error && (
              <button type="button" disabled={ocupado} className="text-xs text-violet-200 underline" onClick={async () => {
                establecerOcupado(true);
                try {
                  await alRecargar();
                  establecerBorrador(null);
                  establecerMensaje(null);
                } catch (error) {
                  establecerMensaje({ text: obtenerMensajeError(error, 'No se pudo recargar el menú'), error: true });
                } finally {
                  establecerOcupado(false);
                }
              }}>Recargar orden</button>
            )}
          </div>
        )}
      </div>
      <div className="items-start gap-4 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={panel === 'orden' ? '' : 'hidden lg:block'}>
          <ListaOrdenMenu grupos={grupos} deshabilitado={ocupado} alCambiar={(siguiente) => {
            establecerBorrador(siguiente);
            establecerMensaje(null);
          }} />
        </div>
        <div className={`min-w-0 lg:sticky lg:top-24 ${panel === 'vista-previa' ? '' : 'hidden lg:block'}`}>
          <VistaPreviaMenu seccion={seccion} elementos={elementosVistaPrevia} pantalla={pantalla} alCambiarPantalla={alCambiarPantalla} />
        </div>
      </div>
    </section>
  );
}
