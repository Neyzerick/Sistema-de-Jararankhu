import { useEffect, useState, type FormEvent } from 'react';
import {
  SECCIONES_MENU, seccionesMenu,
  type CategoriaMenu, type Destino, type ProductoMenu,
} from '@/lib/catalogo';
import { obtenerMensajeError } from '@/lib/errores';
import { DestinoProducto, TiposProducto } from './opciones-producto';
import { ImagenProducto } from './imagen-producto';

export interface ProductoCatalogo extends ProductoMenu {
  price: number | null;
  isArchived: boolean;
  canDelete: boolean;
  usedCount: number;
}

const productoVacio = {
  name: '',
  description: '',
  imageUrl: '',
  category: '',
  price: '',
  isComplimentary: false,
  isAdditional: false,
  isYapa: false,
  isAvailable: true,
  destination: 'COCINA' as Destino,
};

function crearBorrador(producto?: ProductoCatalogo) {
  return producto ? {
    name: producto.name,
    description: producto.description ?? '',
    imageUrl: producto.imageUrl ?? '',
    category: producto.category,
    price: producto.price?.toString() ?? '',
    isComplimentary: producto.isComplimentary,
    isAdditional: producto.isAdditional,
    isYapa: producto.isYapa,
    isAvailable: producto.isAvailable,
    destination: producto.destination,
  } : productoVacio;
}

type Borrador = ReturnType<typeof crearBorrador>;
type CambioProducto = Partial<Omit<Borrador, 'price'> & { price: number | null }>;

const estiloCampo = 'w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white';

export type GuardarProducto = (cambios: CambioProducto, imagen?: File) => Promise<void>;

export function useEditorProducto(producto: ProductoCatalogo | undefined, alGuardar: GuardarProducto) {
  const [borrador, establecerBorrador] = useState<Borrador | null>(null);
  const [ocupado, establecerOcupado] = useState(false);
  const [error, establecerError] = useState('');
  const [foto, establecerFoto] = useState<{ file: File; preview: string } | null>(null);
  const base = crearBorrador(producto);
  const campos = borrador ?? base;
  const claves = Object.keys(base) as (keyof Borrador)[];
  const modificado = claves.filter((clave) => !producto || campos[clave] !== base[clave]);

  useEffect(() => {
    if (foto) return () => URL.revokeObjectURL(foto.preview);
  }, [foto]);

  function seleccionarImagen(archivo: File) {
    establecerFoto({ file: archivo, preview: URL.createObjectURL(archivo) });
    establecerError('');
  }

  function eliminarImagen() {
    establecerFoto(null);
    actualizar('imageUrl', '');
  }

  function actualizar<Key extends keyof Borrador>(clave: Key, valor: Borrador[Key]) {
    establecerBorrador((anterior) => ({ ...anterior ?? base, [clave]: valor }));
    establecerError('');
  }

  function restablecer() {
    establecerBorrador(null);
    establecerFoto(null);
    establecerError('');
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (ocupado || (!modificado.length && !foto)) return;
    if (!campos.category) {
      establecerError('Selecciona una categoría.');
      return;
    }
    if (!seccionesMenu.some((seccion) => campos[SECCIONES_MENU[seccion].indicador])) {
      establecerError('Selecciona al menos una sección del menú.');
      return;
    }
    if (campos.isAdditional && !campos.price.trim()) {
      establecerError('Ingresa el precio del adicional.');
      return;
    }
    const cuerpoSolicitud = {
      ...campos,
      price: campos.price.trim() ? Number(campos.price) : null,
    };
    establecerOcupado(true);
    establecerError('');
    try {
      await alGuardar(Object.fromEntries(modificado.map((clave) => [clave, cuerpoSolicitud[clave]])), foto?.file);
      establecerBorrador(null);
      establecerFoto(null);
    } catch (error) {
      establecerError(obtenerMensajeError(error, 'No se pudo guardar el producto'));
    } finally {
      establecerOcupado(false);
    }
  }

  return { campos, ocupado, modificado: modificado.length > 0 || !!foto, error, actualizar, restablecer, guardar, foto, seleccionarImagen, eliminarImagen };
}

export function NuevoProducto({ categorias, alGuardar, alCerrar }: {
  categorias: CategoriaMenu[];
  alGuardar: GuardarProducto;
  alCerrar: () => void;
}) {
  const editor = useEditorProducto(undefined, alGuardar);
  return (
    <div className="rounded-2xl border border-white/10 bg-[#111a2e] p-4">
      <EditorProducto categorias={categorias} editor={editor} alCerrar={alCerrar} />
    </div>
  );
}

export function CampoPrecioProducto({ editor, idFormulario }: {
  editor: ReturnType<typeof useEditorProducto>;
  idFormulario?: string;
}) {
  return (
    <input aria-label="Precio adicional (Bs)" form={idFormulario} type="number" min="0" max="99999999.99" step="0.01"
      className={idFormulario ? 'h-8 w-20 max-w-full rounded-lg border border-violet-400/45 bg-[#09101c] px-1.5 text-center text-[11px] tabular-nums text-white focus-visible:outline-violet-300' : estiloCampo}
      disabled={editor.ocupado} value={editor.campos.price} onChange={(evento) => editor.actualizar('price', evento.target.value)} />
  );
}

export function EditorProducto({ producto, categorias, editor, alCerrar, id, mostrarUso }: {
  producto?: ProductoCatalogo;
  categorias: CategoriaMenu[];
  editor: ReturnType<typeof useEditorProducto>;
  alCerrar: () => void;
  id?: string;
  mostrarUso?: boolean;
}) {
  const { campos, actualizar, guardar, ocupado, modificado, error, foto, seleccionarImagen, eliminarImagen } = editor;
  const precioYDisponibilidad = (
    <fieldset disabled={ocupado} className="flex min-w-0 flex-wrap items-end gap-x-4 gap-y-2">
      <label className="min-w-0 space-y-1 text-xs font-semibold text-slate-400">
        <span>Precio adicional (Bs)</span>
        <CampoPrecioProducto editor={editor} />
      </label>
      <label className="flex min-h-9 items-center gap-2">
        <input type="checkbox" role="switch" className="accent-violet-500"
          checked={campos.isAvailable} onChange={(evento) => actualizar('isAvailable', evento.target.checked)} />
        Activo
      </label>
    </fieldset>
  );
  return (
    <form id={id} aria-label={producto ? `Editar ${producto.name}` : 'Nuevo producto'} onSubmit={guardar} className="text-sm text-slate-200">
      <div>
        {!producto && <h3 className="mb-3 font-bold text-white">Nuevo producto</h3>}
        {!producto && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
              <div>
                <p className="mb-1 text-xs font-semibold text-slate-400">Tipo</p>
                <TiposProducto secciones={campos} alAlternar={actualizar} deshabilitado={ocupado} />
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold text-slate-400">Destino</p>
                <DestinoProducto destino={campos.destination} deshabilitado={ocupado}
                  alCambiar={(valor) => actualizar('destination', valor)} />
              </div>
            </div>
            {precioYDisponibilidad}
          </div>
        )}
        <details open={producto ? undefined : true} className="mt-3">
          <summary className="cursor-pointer text-xs font-semibold text-violet-200">Detalles del producto</summary>
          {mostrarUso && producto && (
            <p className="mt-2 text-xs text-slate-400">
              {producto.usedCount === 1 ? '1 pedido histórico' : `${producto.usedCount} pedidos históricos`}
            </p>
          )}
          <fieldset disabled={ocupado} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
            <label>Nombre
              <input className={estiloCampo} value={campos.name} onChange={(evento) => actualizar('name', evento.target.value)} />
            </label>
            <label>Categoría
              <select required className={estiloCampo} value={campos.category} onChange={(evento) => actualizar('category', evento.target.value)}>
                <option value="" disabled>Selecciona una categoría</option>
                {categorias.map(({ id, name: nombre }) => <option key={id} value={id}>{nombre}</option>)}
              </select>
            </label>
            <label className="sm:col-span-2">Descripción
              <textarea className={estiloCampo} rows={2} value={campos.description}
                onChange={(evento) => actualizar('description', evento.target.value)} />
            </label>
            <ImagenProducto imagen={foto?.preview ?? campos.imageUrl} archivoPendiente={foto?.file.name}
              deshabilitado={ocupado} alSeleccionar={seleccionarImagen} alEliminar={eliminarImagen} />
          </fieldset>
        </details>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {error && <p role="alert" className="mr-auto text-xs text-rose-300">{error}</p>}
        <button type="button" disabled={ocupado}
          onClick={alCerrar} className="rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-40">
          {modificado ? 'Cancelar' : 'Cerrar'}
        </button>
        <button type="submit" disabled={ocupado || !modificado}
          className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40">
          {ocupado ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
