import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

export type OrigenArrastre = {
  tipo: 'category' | 'product';
  clave: string;
  categoria: string;
  nombre: string;
  detalle?: string;
  urlImagen?: string | null;
};

export type DestinoArrastre = { clave: string; lado: 'before' | 'after' };

type Posicion = { x: number; y: number };
type Arrastre = {
  origen: OrigenArrastre;
  botonArrastre: HTMLButtonElement;
  idPuntero: number;
  inicio: Posicion;
  punto: Posicion;
  desplazamiento: Posicion;
  ancho: number;
  contenedor: Element;
  marco: number;
  iniciado: boolean;
  destino: DestinoArrastre | null;
};

function contenedorDesplazable(elemento: HTMLElement): Element {
  for (let padre = elemento.parentElement; padre; padre = padre.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(padre).overflowY) && padre.scrollHeight > padre.clientHeight) {
      return padre;
    }
  }
  return document.scrollingElement ?? document.documentElement;
}

function buscarDestino(raiz: HTMLElement | null, origen: OrigenArrastre, { x, y }: Posicion): DestinoArrastre | null {
  const coincidencia = document.elementFromPoint(x, y);
  const grupo = coincidencia?.closest<HTMLElement>('[data-order-category]');
  if (!grupo || !raiz?.contains(grupo)) return null;
  const categoria = grupo.dataset.orderCategory;
  if (origen.tipo === 'product' && categoria !== origen.categoria) return null;

  const destino = origen.tipo === 'category' ? grupo : coincidencia?.closest<HTMLElement>('[data-order-product]');
  const clave = origen.tipo === 'category' ? categoria : destino?.dataset.orderProduct;
  if (!destino || !clave || clave === origen.clave) return null;
  const rectangulo = destino.getBoundingClientRect();
  return { clave, lado: y < rectangulo.top + rectangulo.height / 2 ? 'before' : 'after' };
}

function posicionFlotante({ punto, desplazamiento: offset, ancho }: Arrastre) {
  const x = Math.min(Math.max(8, punto.x - offset.x), Math.max(8, innerWidth - ancho - 8));
  const y = Math.min(Math.max(8, punto.y - offset.y), Math.max(8, innerHeight - 56));
  return `translate3d(${x}px, ${y}px, 0)`;
}

export function useArrastreMenu(
  raiz: RefObject<HTMLDivElement | null>,
  flotante: RefObject<HTMLDivElement | null>,
  alSoltar: (origen: OrigenArrastre, destino: DestinoArrastre) => void,
) {
  const arrastre = useRef<Arrastre | null>(null);
  const [activo, establecerActivo] = useState<{ source: OrigenArrastre; width: number; transform: string } | null>(null);
  const [destino, establecerDestino] = useState<DestinoArrastre | null>(null);

  useEffect(() => {
    function cancelar(evento: KeyboardEvent) {
      if (evento.key !== 'Escape' || !arrastre.current) return;
      evento.preventDefault();
      limpiarArrastre();
      establecerActivo(null);
      establecerDestino(null);
    }
    function limpiarArrastre() {
      const actual = arrastre.current;
      if (!actual) return;
      arrastre.current = null;
      cancelAnimationFrame(actual.marco);
      if (actual.botonArrastre.hasPointerCapture(actual.idPuntero)) actual.botonArrastre.releasePointerCapture(actual.idPuntero);
    }
    window.addEventListener('keydown', cancelar);
    return () => {
      window.removeEventListener('keydown', cancelar);
      limpiarArrastre();
    };
  }, []);

  function seguimiento() {
    const actual = arrastre.current;
    if (!actual) return;
    if (!actual.iniciado && Math.hypot(actual.punto.x - actual.inicio.x, actual.punto.y - actual.inicio.y) >= 4) {
      actual.iniciado = true;
      establecerActivo({ source: actual.origen, width: actual.ancho, transform: posicionFlotante(actual) });
    }
    if (actual.iniciado) {
      const rectangulo = actual.contenedor.getBoundingClientRect();
      const superior = Math.max(0, rectangulo.top);
      const inferior = actual.contenedor === document.scrollingElement ? innerHeight : Math.min(innerHeight, rectangulo.bottom);
      const distancia = actual.punto.y < superior + 48 ? -10 : actual.punto.y > inferior - 48 ? 10 : 0;
      if (distancia) actual.contenedor.scrollBy(0, distancia);
      if (flotante.current) flotante.current.style.transform = posicionFlotante(actual);

      const siguiente = buscarDestino(raiz.current, actual.origen, actual.punto);
      if (siguiente?.clave !== actual.destino?.clave || siguiente?.lado !== actual.destino?.lado) {
        actual.destino = siguiente;
        establecerDestino(siguiente);
      }
    }
    actual.marco = requestAnimationFrame(seguimiento);
  }

  function inicio(evento: PointerEvent<HTMLButtonElement>, origen: OrigenArrastre) {
    if (!evento.isPrimary || evento.button !== 0 || arrastre.current) return;
    const manejar = evento.currentTarget;
    const fila = manejar.closest<HTMLElement>('[data-order-handle-row]') ?? manejar;
    const rectangulo = fila.getBoundingClientRect();
    const ancho = Math.min(rectangulo.width, 320, innerWidth - 16);
    const punto = { x: evento.clientX, y: evento.clientY };
    manejar.setPointerCapture(evento.pointerId);
    arrastre.current = {
      origen, botonArrastre: manejar, idPuntero: evento.pointerId, inicio: punto, punto, ancho,
      desplazamiento: { x: Math.min(punto.x - rectangulo.left, ancho - 16), y: punto.y - rectangulo.top },
      contenedor: contenedorDesplazable(manejar), marco: requestAnimationFrame(seguimiento),
      iniciado: false, destino: null,
    };
  }

  function mover(evento: PointerEvent<HTMLButtonElement>) {
    const actual = arrastre.current;
    if (actual?.idPuntero === evento.pointerId) actual.punto = { x: evento.clientX, y: evento.clientY };
  }

  function finalizar(evento: PointerEvent<HTMLButtonElement>, soltado: boolean) {
    const actual = arrastre.current;
    if (!actual || actual.idPuntero !== evento.pointerId) return;
    arrastre.current = null;
    cancelAnimationFrame(actual.marco);
    establecerActivo(null);
    establecerDestino(null);
    const punto = { x: evento.clientX, y: evento.clientY };
    if (!soltado || Math.hypot(punto.x - actual.inicio.x, punto.y - actual.inicio.y) < 4) return;
    const destinoLocal = buscarDestino(raiz.current, actual.origen, punto);
    if (destinoLocal) alSoltar(actual.origen, destinoLocal);
  }

  return { activo, destino, inicio, mover, finalizar };
}
