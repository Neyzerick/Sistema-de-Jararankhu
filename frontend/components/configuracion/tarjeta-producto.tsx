import { CampoPrecioProducto, EditorProducto } from './editor-producto';
import { useEdicionProductoEnLista, type PropiedadesProductoEnLista } from './edicion-producto-en-lista';
import { DestinoProducto, TiposProducto } from './opciones-producto';
import { AccionesProducto, MiniaturaProducto, PrecioProducto } from './presentacion-producto';

export function TarjetaProducto(propiedades: PropiedadesProductoEnLista) {
  const { producto, categorias, oculto } = propiedades;
  const { editor, editando, error, idFormulario, cerrarEditor, acciones } = useEdicionProductoEnLista(propiedades);
  const categoria = producto.menuCategory.name;

  return (
    <article hidden={oculto} aria-label={producto.name}
      className={`min-w-0 rounded-xl border shadow-sm ${editando ? 'border-violet-400 bg-[#1c203d]' : 'border-white/10 bg-[#111a2e]'}`}>
      <div className="p-2.5">
        <div className="flex items-start gap-2.5">
          <MiniaturaProducto producto={producto} />
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-sm font-bold leading-tight text-white">{producto.name}</h3>
            <p className="mt-0.5 break-words text-[11px] text-slate-400">{categoria}{producto.isArchived && ' · Archivado'}</p>
          </div>
          <div className="max-w-24 shrink-0 text-right leading-none">
            {editando ? <CampoPrecioProducto editor={editor} idFormulario={idFormulario} /> : <PrecioProducto producto={producto} />}
          </div>
        </div>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-white/10 pt-1.5">
          <div className="flex flex-wrap items-center justify-start gap-1.5">
            <TiposProducto secciones={editor.campos} alAlternar={editando ? editor.actualizar : undefined} deshabilitado={editor.ocupado} />
            <DestinoProducto destino={editor.campos.destination} deshabilitado={editor.ocupado}
              alCambiar={editando ? (valor) => editor.actualizar('destination', valor) : undefined} />
          </div>
          <AccionesProducto {...acciones} />
        </div>
      </div>
      {(editando || error) && (
        <div className="rounded-b-xl border-t border-white/10 bg-[#09101c]/65 px-3 pb-3">
          {editando && <EditorProducto producto={producto} categorias={categorias} editor={editor} alCerrar={cerrarEditor} id={idFormulario} mostrarUso />}
          {error && <p role="alert" className="pt-3 text-xs text-rose-300">{error}</p>}
        </div>
      )}
    </article>
  );
}
