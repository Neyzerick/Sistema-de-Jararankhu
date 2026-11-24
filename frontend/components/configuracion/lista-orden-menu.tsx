import { ArrowDown, ArrowUp, GripVertical, Layers, Package } from 'lucide-react';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ProductoCatalogo } from './editor-producto';
import { useArrastreMenu, type DestinoArrastre, type OrigenArrastre } from './arrastre-menu';

export type GrupoOrdenMenu = { categoria: string; etiqueta: string; elementos: ProductoCatalogo[] };

function reordenar<T>(elementos: T[], desde: number, hasta: number) {
  const siguiente = [...elementos];
  const [elemento] = siguiente.splice(desde, 1);
  siguiente.splice(hasta, 0, elemento);
  return siguiente;
}

function indiceInsercion(desde: number, hasta: number, lado: DestinoArrastre['lado']) {
  const posicion = hasta + (lado === 'after' ? 1 : 0);
  return desde < posicion ? posicion - 1 : posicion;
}

function FlechasOrden({ etiqueta, indice, longitud, deshabilitado, alMover }: {
  etiqueta: string;
  indice: number;
  longitud: number;
  deshabilitado: boolean;
  alMover: (indice: number) => void;
}) {
  const claseCss = 'rounded-lg p-2 text-slate-300 hover:bg-white/10 disabled:opacity-30';
  return (
    <div className="flex shrink-0">
      <button type="button" aria-label={`Subir ${etiqueta}`} disabled={deshabilitado || indice === 0}
        onClick={() => alMover(indice - 1)} className={claseCss}><ArrowUp className="h-4 w-4" /></button>
      <button type="button" aria-label={`Bajar ${etiqueta}`} disabled={deshabilitado || indice === longitud - 1}
        onClick={() => alMover(indice + 1)} className={claseCss}><ArrowDown className="h-4 w-4" /></button>
    </div>
  );
}

function PuntoDeInsercion({ lado }: { lado?: DestinoArrastre['lado'] }) {
  if (!lado) return null;
  return (
    <span aria-hidden="true" data-drop-position={lado}
      className={`pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-violet-300 ring-2 ring-violet-500/30 ${lado === 'before' ? '-top-1' : '-bottom-1'}`} />
  );
}

export function ListaOrdenMenu({ grupos: gruposLocal, deshabilitado, alCambiar }: {
  grupos: GrupoOrdenMenu[];
  deshabilitado: boolean;
  alCambiar: (grupos: GrupoOrdenMenu[]) => void;
}) {
  function moverCategoria(desde: number, hasta: number) {
    if (desde !== hasta) alCambiar(reordenar(gruposLocal, desde, hasta));
  }

  function moverProducto(indiceGrupo: number, desde: number, hasta: number) {
    if (desde === hasta) return;
    const grupo = gruposLocal[indiceGrupo];
    const siguiente = [...gruposLocal];
    siguiente[indiceGrupo] = { ...grupo, elementos: reordenar(grupo.elementos, desde, hasta) };
    alCambiar(siguiente);
  }

  function alSoltar(origen: OrigenArrastre, destino: DestinoArrastre) {
    const indiceGrupo = gruposLocal.findIndex(({ categoria }) => categoria === origen.categoria);
    if (indiceGrupo < 0 || deshabilitado) return;
    if (origen.tipo === 'category') {
      const hasta = gruposLocal.findIndex(({ categoria }) => categoria === destino.clave);
      if (hasta >= 0) moverCategoria(indiceGrupo, indiceInsercion(indiceGrupo, hasta, destino.lado));
      return;
    }
    const elementos = gruposLocal[indiceGrupo].elementos;
    const desde = elementos.findIndex(({ id }) => String(id) === origen.clave);
    const hasta = elementos.findIndex(({ id }) => String(id) === destino.clave);
    if (desde >= 0 && hasta >= 0) moverProducto(indiceGrupo, desde, indiceInsercion(desde, hasta, destino.lado));
  }

  const raiz = useRef<HTMLDivElement>(null);
  const flotante = useRef<HTMLDivElement>(null);
  const arrastre = useArrastreMenu(raiz, flotante, alSoltar);
  const origenActivo = arrastre.activo?.source;

  function manejar(origen: OrigenArrastre, etiqueta = origen.nombre) {
    return (
      <button type="button" aria-label={`Arrastrar ${etiqueta}`} disabled={deshabilitado} tabIndex={-1}
        className="shrink-0 cursor-grab touch-none rounded-lg p-2 text-slate-300 hover:bg-white/10 active:cursor-grabbing disabled:opacity-40"
        onPointerDown={(evento) => arrastre.inicio(evento, origen)}
        onPointerMove={arrastre.mover}
        onPointerUp={(evento) => arrastre.finalizar(evento, true)}
        onPointerCancel={(evento) => arrastre.finalizar(evento, false)}
        onLostPointerCapture={(evento) => arrastre.finalizar(evento, false)}>
        <GripVertical aria-hidden="true" className="h-5 w-5" />
      </button>
    );
  }

  return (
    <div ref={raiz} className="space-y-4">
      {gruposLocal.map(({ categoria, etiqueta, elementos }, indiceGrupo) => {
        const origenCategoria: OrigenArrastre = { tipo: 'category', clave: categoria, categoria, nombre: etiqueta, detalle: 'Categoría' };
        const categoriaEnArrastre = origenActivo?.tipo === 'category' && origenActivo.clave === categoria;
        const ladoCategoria = origenActivo?.tipo === 'category' && arrastre.destino?.clave === categoria ? arrastre.destino.lado : undefined;
        return (
          <section key={categoria} aria-label={`Orden de ${etiqueta}`} data-order-category={categoria}
            className={`relative rounded-xl border bg-[#111a2e] transition-colors ${categoriaEnArrastre ? 'border-dashed border-violet-400/70' : 'border-white/10'}`}>
            <PuntoDeInsercion lado={ladoCategoria} />
            <header data-order-handle-row className="flex items-center gap-2 rounded-t-xl border-b border-white/10 bg-[#0d1527] p-2">
              {manejar(origenCategoria, `categoría ${etiqueta}`)}
              <h4 className="min-w-0 flex-1 break-words text-sm font-bold text-sky-100">{etiqueta}</h4>
              <FlechasOrden etiqueta={`categoría ${etiqueta}`} indice={indiceGrupo} longitud={gruposLocal.length}
                deshabilitado={deshabilitado || Boolean(origenActivo)} alMover={(hasta) => moverCategoria(indiceGrupo, hasta)} />
            </header>
            <ol className={`space-y-2 p-2 transition-opacity ${categoriaEnArrastre ? 'opacity-40' : ''}`}>
              {elementos.map((elemento, indice) => {
                const clave = String(elemento.id);
                const origen: OrigenArrastre = { tipo: 'product', clave, categoria, nombre: elemento.name, detalle: etiqueta, urlImagen: elemento.imageUrl };
                const levantado = origenActivo?.tipo === 'product' && origenActivo.clave === clave;
                const lado = origenActivo?.tipo === 'product' && arrastre.destino?.clave === clave ? arrastre.destino.lado : undefined;
                return (
                  <li key={elemento.id} data-order-product={clave} className="relative">
                    <PuntoDeInsercion lado={lado} />
                    <div data-order-handle-row className={`flex items-center gap-2 rounded-lg border bg-[#151f34] p-1.5 transition-transform ${levantado
                      ? 'border-dashed border-violet-400/70 opacity-40' : 'border-white/8'} ${lado === 'before' ? 'translate-y-0.5' : lado === 'after' ? '-translate-y-0.5' : ''}`}>
                      {manejar(origen)}
                      <div className="min-w-0 flex-1 break-words text-sm">
                        <p className="font-semibold text-white">{elemento.name}</p>
                        {!elemento.isAvailable && <p className="text-xs text-slate-400">Inactivo</p>}
                      </div>
                      <FlechasOrden etiqueta={elemento.name} indice={indice} longitud={elementos.length}
                        deshabilitado={deshabilitado || Boolean(origenActivo)} alMover={(hasta) => moverProducto(indiceGrupo, indice, hasta)} />
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      {!gruposLocal.length && <p className="rounded-xl bg-white/5 p-6 text-sm text-slate-400">Esta sección todavía no tiene productos.</p>}
      {arrastre.activo && createPortal(
        <div ref={flotante} aria-hidden="true" data-menu-drag-preview
          style={{ width: arrastre.activo.width, transform: arrastre.activo.transform }}
          className="pointer-events-none fixed left-0 top-0 z-[100] flex min-h-12 items-center gap-3 rounded-xl border border-violet-300/80 bg-[#1d2740] p-2 text-white shadow-xl shadow-black/50">
          {arrastre.activo.source.urlImagen ? (
            // La URL es dinámica y viene del catálogo.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={arrastre.activo.source.urlImagen} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-200">
              {arrastre.activo.source.tipo === 'category' ? <Layers className="h-4 w-4" /> : <Package className="h-4 w-4" />}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{arrastre.activo.source.nombre}</p>
            <p className="truncate text-xs text-violet-200">{arrastre.activo.source.detalle}</p>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
