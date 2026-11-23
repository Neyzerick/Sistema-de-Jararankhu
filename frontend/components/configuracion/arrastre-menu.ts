import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

export type OrigenArrastre = {
  kind: 'category' | 'product';
  key: string;
  category: string;
  name: string;
  detail?: string;
  imageUrl?: string | null;
};

export type DestinoArrastre = { key: string; side: 'before' | 'after' };

type Posicion = { x: number; y: number };
type Arrastre = {
  source: OrigenArrastre;
  handle: HTMLButtonElement;
  pointerId: number;
  start: Posicion;
  point: Posicion;
  offset: Posicion;
  width: number;
  scroll: Element;
  frame: number;
  started: boolean;
  target: DestinoArrastre | null;
};

function scrollContainer(element: HTMLElement): Element {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) {
      return parent;
    }
  }
  return document.scrollingElement ?? document.documentElement;
}

function findTarget(root: HTMLElement | null, source: OrigenArrastre, { x, y }: Posicion): DestinoArrastre | null {
  const hit = document.elementFromPoint(x, y);
  const group = hit?.closest<HTMLElement>('[data-order-category]');
  if (!group || !root?.contains(group)) return null;
  const category = group.dataset.orderCategory;
  if (source.kind === 'product' && category !== source.category) return null;

  const target = source.kind === 'category' ? group : hit?.closest<HTMLElement>('[data-order-product]');
  const key = source.kind === 'category' ? category : target?.dataset.orderProduct;
  if (!target || !key || key === source.key) return null;
  const rect = target.getBoundingClientRect();
  return { key, side: y < rect.top + rect.height / 2 ? 'before' : 'after' };
}

function floatingPosition({ point, offset, width }: Arrastre) {
  const x = Math.min(Math.max(8, point.x - offset.x), Math.max(8, innerWidth - width - 8));
  const y = Math.min(Math.max(8, point.y - offset.y), Math.max(8, innerHeight - 56));
  return `translate3d(${x}px, ${y}px, 0)`;
}

export function useArrastreMenu(
  root: RefObject<HTMLDivElement | null>,
  floating: RefObject<HTMLDivElement | null>,
  onDrop: (source: OrigenArrastre, target: DestinoArrastre) => void,
) {
  const drag = useRef<Arrastre | null>(null);
  const [active, setActive] = useState<{ source: OrigenArrastre; width: number; transform: string } | null>(null);
  const [target, setTarget] = useState<DestinoArrastre | null>(null);

  useEffect(() => {
    function cancel(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !drag.current) return;
      event.preventDefault();
      clearDrag();
      setActive(null);
      setTarget(null);
    }
    function clearDrag() {
      const current = drag.current;
      if (!current) return;
      drag.current = null;
      cancelAnimationFrame(current.frame);
      if (current.handle.hasPointerCapture(current.pointerId)) current.handle.releasePointerCapture(current.pointerId);
    }
    window.addEventListener('keydown', cancel);
    return () => {
      window.removeEventListener('keydown', cancel);
      clearDrag();
    };
  }, []);

  function track() {
    const current = drag.current;
    if (!current) return;
    if (!current.started && Math.hypot(current.point.x - current.start.x, current.point.y - current.start.y) >= 4) {
      current.started = true;
      setActive({ source: current.source, width: current.width, transform: floatingPosition(current) });
    }
    if (current.started) {
      const rect = current.scroll.getBoundingClientRect();
      const top = Math.max(0, rect.top);
      const bottom = current.scroll === document.scrollingElement ? innerHeight : Math.min(innerHeight, rect.bottom);
      const distance = current.point.y < top + 48 ? -10 : current.point.y > bottom - 48 ? 10 : 0;
      if (distance) current.scroll.scrollBy(0, distance);
      if (floating.current) floating.current.style.transform = floatingPosition(current);

      const next = findTarget(root.current, current.source, current.point);
      if (next?.key !== current.target?.key || next?.side !== current.target?.side) {
        current.target = next;
        setTarget(next);
      }
    }
    current.frame = requestAnimationFrame(track);
  }

  function start(event: PointerEvent<HTMLButtonElement>, source: OrigenArrastre) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    const handle = event.currentTarget;
    const row = handle.closest<HTMLElement>('[data-order-handle-row]') ?? handle;
    const rect = row.getBoundingClientRect();
    const width = Math.min(rect.width, 320, innerWidth - 16);
    const point = { x: event.clientX, y: event.clientY };
    handle.setPointerCapture(event.pointerId);
    drag.current = {
      source, handle, pointerId: event.pointerId, start: point, point, width,
      offset: { x: Math.min(point.x - rect.left, width - 16), y: point.y - rect.top },
      scroll: scrollContainer(handle), frame: requestAnimationFrame(track),
      started: false, target: null,
    };
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (current?.pointerId === event.pointerId) current.point = { x: event.clientX, y: event.clientY };
  }

  function finish(event: PointerEvent<HTMLButtonElement>, dropped: boolean) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    cancelAnimationFrame(current.frame);
    setActive(null);
    setTarget(null);
    const point = { x: event.clientX, y: event.clientY };
    if (!dropped || Math.hypot(point.x - current.start.x, point.y - current.start.y) < 4) return;
    const destination = findTarget(root.current, current.source, point);
    if (destination) onDrop(current.source, destination);
  }

  return { active, target, start, move, finish };
}
