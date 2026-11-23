import { useEffect, useState, type FormEvent } from 'react';
import {
  MENU_SECTIONS, menuSections,
  type CategoriaMenu, type Destination, type MenuProduct,
} from '@/lib/catalogo';
import { getErrorMessage } from '@/lib/errors';
import { DestinoProducto, TiposProducto } from './opciones-producto';
import { ImagenProducto } from './imagen-producto';

export interface CatalogProduct extends MenuProduct {
  price: number | null;
  isArchived: boolean;
  canDelete: boolean;
  usedCount: number;
}

const emptyProduct = {
  name: '',
  description: '',
  imageUrl: '',
  category: '',
  price: '',
  isComplimentary: false,
  isAdditional: false,
  isYapa: false,
  isAvailable: true,
  destination: 'COCINA' as Destination,
};

function draftFor(product?: CatalogProduct) {
  return product ? {
    name: product.name,
    description: product.description ?? '',
    imageUrl: product.imageUrl ?? '',
    category: product.category,
    price: product.price?.toString() ?? '',
    isComplimentary: product.isComplimentary,
    isAdditional: product.isAdditional,
    isYapa: product.isYapa,
    isAvailable: product.isAvailable,
    destination: product.destination,
  } : emptyProduct;
}

type Draft = ReturnType<typeof draftFor>;
type ProductChange = Partial<Omit<Draft, 'price'> & { price: number | null }>;

const inputClass = 'w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white';

export type GuardarProducto = (changes: ProductChange, image?: File) => Promise<void>;

export function useEditorProducto(product: CatalogProduct | undefined, onSave: GuardarProducto) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const base = draftFor(product);
  const fields = draft ?? base;
  const keys = Object.keys(base) as (keyof Draft)[];
  const changed = keys.filter((key) => !product || fields[key] !== base[key]);

  useEffect(() => {
    if (photo) return () => URL.revokeObjectURL(photo.preview);
  }, [photo]);

  function selectImage(file: File) {
    setPhoto({ file, preview: URL.createObjectURL(file) });
    setError('');
  }

  function removeImage() {
    setPhoto(null);
    update('imageUrl', '');
  }

  function update<Key extends keyof Draft>(key: Key, value: Draft[Key]) {
    setDraft((previous) => ({ ...previous ?? base, [key]: value }));
    setError('');
  }

  function reset() {
    setDraft(null);
    setPhoto(null);
    setError('');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || (!changed.length && !photo)) return;
    if (!fields.category) {
      setError('Selecciona una categoría.');
      return;
    }
    if (!menuSections.some((section) => fields[MENU_SECTIONS[section].flag])) {
      setError('Selecciona al menos una sección del menú.');
      return;
    }
    if (fields.isAdditional && !fields.price.trim()) {
      setError('Ingresa el precio del adicional.');
      return;
    }
    const payload = {
      ...fields,
      price: fields.price.trim() ? Number(fields.price) : null,
    };
    setBusy(true);
    setError('');
    try {
      await onSave(Object.fromEntries(changed.map((key) => [key, payload[key]])), photo?.file);
      setDraft(null);
      setPhoto(null);
    } catch (error) {
      setError(getErrorMessage(error, 'No se pudo guardar el producto'));
    } finally {
      setBusy(false);
    }
  }

  return { fields, busy, changed: changed.length > 0 || !!photo, error, update, reset, save, photo, selectImage, removeImage };
}

export function NuevoProducto({ categories, onSave, onClose }: {
  categories: CategoriaMenu[];
  onSave: GuardarProducto;
  onClose: () => void;
}) {
  const editor = useEditorProducto(undefined, onSave);
  return (
    <div className="rounded-2xl border border-white/10 bg-[#111a2e] p-4">
      <EditorProducto categories={categories} editor={editor} onClose={onClose} />
    </div>
  );
}

export function CampoPrecioProducto({ editor, formId }: {
  editor: ReturnType<typeof useEditorProducto>;
  formId?: string;
}) {
  return (
    <input aria-label="Precio adicional (Bs)" form={formId} type="number" min="0" max="99999999.99" step="0.01"
      className={formId ? 'h-8 w-20 max-w-full rounded-lg border border-violet-400/45 bg-[#09101c] px-1.5 text-center text-[11px] tabular-nums text-white focus-visible:outline-violet-300' : inputClass}
      disabled={editor.busy} value={editor.fields.price} onChange={(event) => editor.update('price', event.target.value)} />
  );
}

export function EditorProducto({ product, categories, editor, onClose, id, showUsage }: {
  product?: CatalogProduct;
  categories: CategoriaMenu[];
  editor: ReturnType<typeof useEditorProducto>;
  onClose: () => void;
  id?: string;
  showUsage?: boolean;
}) {
  const { fields, update, save, busy, changed, error, photo, selectImage, removeImage } = editor;
  const priceAndAvailability = (
    <fieldset disabled={busy} className="flex min-w-0 flex-wrap items-end gap-x-4 gap-y-2">
      <label className="min-w-0 space-y-1 text-xs font-semibold text-slate-400">
        <span>Precio adicional (Bs)</span>
        <CampoPrecioProducto editor={editor} />
      </label>
      <label className="flex min-h-9 items-center gap-2">
        <input type="checkbox" role="switch" className="accent-violet-500"
          checked={fields.isAvailable} onChange={(event) => update('isAvailable', event.target.checked)} />
        Activo
      </label>
    </fieldset>
  );
  return (
    <form id={id} aria-label={product ? `Editar ${product.name}` : 'Nuevo producto'} onSubmit={save} className="text-sm text-slate-200">
      <div>
        {!product && <h3 className="mb-3 font-bold text-white">Nuevo producto</h3>}
        {!product && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
              <div>
                <p className="mb-1 text-xs font-semibold text-slate-400">Tipo</p>
                <TiposProducto sections={fields} onToggle={update} disabled={busy} />
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold text-slate-400">Destino</p>
                <DestinoProducto destination={fields.destination} disabled={busy}
                  onChange={(value) => update('destination', value)} />
              </div>
            </div>
            {priceAndAvailability}
          </div>
        )}
        <details open={product ? undefined : true} className="mt-3">
          <summary className="cursor-pointer text-xs font-semibold text-violet-200">Detalles del producto</summary>
          {showUsage && product && (
            <p className="mt-2 text-xs text-slate-400">
              {product.usedCount === 1 ? '1 pedido histórico' : `${product.usedCount} pedidos históricos`}
            </p>
          )}
          <fieldset disabled={busy} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
            <label>Nombre
              <input className={inputClass} value={fields.name} onChange={(event) => update('name', event.target.value)} />
            </label>
            <label>Categoría
              <select required className={inputClass} value={fields.category} onChange={(event) => update('category', event.target.value)}>
                <option value="" disabled>Selecciona una categoría</option>
                {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="sm:col-span-2">Descripción
              <textarea className={inputClass} rows={2} value={fields.description}
                onChange={(event) => update('description', event.target.value)} />
            </label>
            <ImagenProducto image={photo?.preview ?? fields.imageUrl} pendingFile={photo?.file.name}
              disabled={busy} onSelect={selectImage} onRemove={removeImage} />
          </fieldset>
        </details>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {error && <p role="alert" className="mr-auto text-xs text-rose-300">{error}</p>}
        <button type="button" disabled={busy}
          onClick={onClose} className="rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-40">
          {changed ? 'Cancelar' : 'Cerrar'}
        </button>
        <button type="submit" disabled={busy || !changed}
          className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40">
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
