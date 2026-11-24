import { CampoPrecioProducto, EditorProducto } from './editor-producto';
import { useEdicionProductoEnLista, type PropiedadesProductoEnLista } from './edicion-producto-en-lista';
import { DestinoProducto, TiposProducto } from './opciones-producto';
import { AccionesProducto, MiniaturaProducto, PrecioProducto } from './presentacion-producto';

const celda = 'px-2.5 py-3 sm:px-4';

export function FilaProducto(propiedades: PropiedadesProductoEnLista) {
  const { producto, categorias, oculto } = propiedades;
  const { editor, editando, error, idFormulario, cerrarEditor, acciones } = useEdicionProductoEnLista(propiedades);

  return (
    <>
      <tr hidden={oculto} aria-label={producto.name}
        className={`border-b border-white/5 transition-colors ${editando
          ? 'bg-violet-500/12 outline-2 -outline-offset-2 outline-violet-400'
          : `hover:bg-white/[0.03] ${producto.isArchived ? 'bg-purple-950/20' : ''}`}`}>
        <th scope="row" className={`${celda} font-normal`}>
          <div className="flex items-center gap-3 text-left">
            <MiniaturaProducto producto={producto} />
            <div className="min-w-0">
              <p className="break-words font-bold leading-tight text-white">{producto.name}</p>
              {producto.description && <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">{producto.description}</p>}
              {producto.usedCount > 0 && <p className="mt-0.5 font-mono text-[10px] text-slate-400">{producto.usedCount} pedidos históricos</p>}
            </div>
          </div>
        </th>
        <td className={celda}>
          <div className="flex justify-center">
            <TiposProducto secciones={editor.campos} alAlternar={editando ? editor.actualizar : undefined} deshabilitado={editor.ocupado} />
          </div>
        </td>
        <td className={celda}>
          <div className="flex justify-center">
            <DestinoProducto destino={editor.campos.destination} deshabilitado={editor.ocupado}
              alCambiar={editando ? (valor) => editor.actualizar('destination', valor) : undefined} />
          </div>
        </td>
        <td className={celda}>
          <p className="break-words font-semibold text-slate-200">{producto.menuCategory.name}</p>
        </td>
        <td className={`${celda} whitespace-nowrap`}>
          {editando ? <CampoPrecioProducto editor={editor} idFormulario={idFormulario} /> : <PrecioProducto producto={producto} />}
        </td>
        <td className={celda}><AccionesProducto {...acciones} /></td>
      </tr>
      {(editando || error) && (
        <tr hidden={oculto} className="border-b border-white/10 bg-[#09101c]/65">
          <td colSpan={6} className="px-3 py-3 text-left sm:px-4">
            {editando && <EditorProducto producto={producto} categorias={categorias} editor={editor} alCerrar={cerrarEditor} id={idFormulario} />}
            {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
          </td>
        </tr>
      )}
    </>
  );
}
