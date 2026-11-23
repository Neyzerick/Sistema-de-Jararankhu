import { CampoPrecioProducto, EditorProducto } from './editor-producto';
import { useEdicionProductoEnLista, type ProductoEnListaProps } from './edicion-producto-en-lista';
import { DestinoProducto, TiposProducto } from './opciones-producto';
import { AccionesProducto, MiniaturaProducto, PrecioProducto } from './presentacion-producto';

const cell = 'px-2.5 py-3 sm:px-4';

export function FilaProducto(props: ProductoEnListaProps) {
  const { product, categories, hidden } = props;
  const { editor, editing, error, formId, closeEditor, actions } = useEdicionProductoEnLista(props);

  return (
    <>
      <tr hidden={hidden} aria-label={product.name}
        className={`border-b border-white/5 transition-colors ${editing
          ? 'bg-violet-500/12 outline-2 -outline-offset-2 outline-violet-400'
          : `hover:bg-white/[0.03] ${product.isArchived ? 'bg-purple-950/20' : ''}`}`}>
        <th scope="row" className={`${cell} font-normal`}>
          <div className="flex items-center gap-3 text-left">
            <MiniaturaProducto product={product} />
            <div className="min-w-0">
              <p className="break-words font-bold leading-tight text-white">{product.name}</p>
              {product.description && <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">{product.description}</p>}
              {product.usedCount > 0 && <p className="mt-0.5 font-mono text-[10px] text-slate-400">{product.usedCount} pedidos históricos</p>}
            </div>
          </div>
        </th>
        <td className={cell}>
          <div className="flex justify-center">
            <TiposProducto sections={editor.fields} onToggle={editing ? editor.update : undefined} disabled={editor.busy} />
          </div>
        </td>
        <td className={cell}>
          <div className="flex justify-center">
            <DestinoProducto destination={editor.fields.destination} disabled={editor.busy}
              onChange={editing ? (value) => editor.update('destination', value) : undefined} />
          </div>
        </td>
        <td className={cell}>
          <p className="break-words font-semibold text-slate-200">{product.menuCategory.name}</p>
        </td>
        <td className={`${cell} whitespace-nowrap`}>
          {editing ? <CampoPrecioProducto editor={editor} formId={formId} /> : <PrecioProducto product={product} />}
        </td>
        <td className={cell}><AccionesProducto {...actions} /></td>
      </tr>
      {(editing || error) && (
        <tr hidden={hidden} className="border-b border-white/10 bg-[#09101c]/65">
          <td colSpan={6} className="px-3 py-3 text-left sm:px-4">
            {editing && <EditorProducto product={product} categories={categories} editor={editor} onClose={closeEditor} id={formId} />}
            {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
          </td>
        </tr>
      )}
    </>
  );
}
