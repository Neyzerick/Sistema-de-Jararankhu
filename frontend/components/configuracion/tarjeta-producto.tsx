import { CampoPrecioProducto, EditorProducto } from './editor-producto';
import { useEdicionProductoEnLista, type ProductoEnListaProps } from './edicion-producto-en-lista';
import { DestinoProducto, TiposProducto } from './opciones-producto';
import { AccionesProducto, MiniaturaProducto, PrecioProducto } from './presentacion-producto';

export function TarjetaProducto(props: ProductoEnListaProps) {
  const { product, categories, hidden } = props;
  const { editor, editing, error, formId, closeEditor, actions } = useEdicionProductoEnLista(props);
  const category = product.menuCategory.name;

  return (
    <article hidden={hidden} aria-label={product.name}
      className={`min-w-0 rounded-xl border shadow-sm ${editing ? 'border-violet-400 bg-[#1c203d]' : 'border-white/10 bg-[#111a2e]'}`}>
      <div className="p-2.5">
        <div className="flex items-start gap-2.5">
          <MiniaturaProducto product={product} />
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-sm font-bold leading-tight text-white">{product.name}</h3>
            <p className="mt-0.5 break-words text-[11px] text-slate-400">{category}{product.isArchived && ' · Archivado'}</p>
          </div>
          <div className="max-w-24 shrink-0 text-right leading-none">
            {editing ? <CampoPrecioProducto editor={editor} formId={formId} /> : <PrecioProducto product={product} />}
          </div>
        </div>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-white/10 pt-1.5">
          <div className="flex flex-wrap items-center justify-start gap-1.5">
            <TiposProducto sections={editor.fields} onToggle={editing ? editor.update : undefined} disabled={editor.busy} />
            <DestinoProducto destination={editor.fields.destination} disabled={editor.busy}
              onChange={editing ? (value) => editor.update('destination', value) : undefined} />
          </div>
          <AccionesProducto {...actions} />
        </div>
      </div>
      {(editing || error) && (
        <div className="rounded-b-xl border-t border-white/10 bg-[#09101c]/65 px-3 pb-3">
          {editing && <EditorProducto product={product} categories={categories} editor={editor} onClose={closeEditor} id={formId} showUsage />}
          {error && <p role="alert" className="pt-3 text-xs text-rose-300">{error}</p>}
        </div>
      )}
    </article>
  );
}
