export const SECCIONES_MENU = {
  CORTESIA: { etiqueta: 'Cortesía', indicador: 'isComplimentary', orden: 'complimentaryOrder' },
  ADICIONAL: { etiqueta: 'Adicional', indicador: 'isAdditional', orden: 'additionalOrder' },
  YAPA: { etiqueta: 'Yapa', indicador: 'isYapa', orden: 'yapaOrder' },
} as const;

export type SeccionMenu = keyof typeof SECCIONES_MENU;
export const seccionesMenu = Object.keys(SECCIONES_MENU) as SeccionMenu[];

export const DESTINOS = {
  COCINA: 'Cocina',
  ENTREGA_DIRECTA: 'Entrega directa',
} as const;
export type Destino = keyof typeof DESTINOS;

export interface CategoriaMenu {
  id: string;
  name: string;
  isArchived: boolean;
  canDelete: boolean;
}

export interface ProductoMenu {
  id: number;
  name: string;
  description?: string | null;
  category: string;
  menuCategory: Pick<CategoriaMenu, 'name'>;
  price?: number | string | null;
  imageUrl?: string | null;
  isComplimentary: boolean;
  isAdditional: boolean;
  isYapa: boolean;
  isAvailable: boolean;
  destination: Destino;
  complimentaryOrder: number;
  additionalOrder: number;
  yapaOrder: number;
}

export function productosPorSeccion<T extends ProductoMenu>(productos: T[], seccion: SeccionMenu) {
  const { indicador, orden: pedido } = SECCIONES_MENU[seccion];
  return productos.filter((producto) => producto[indicador])
    .sort((primero, segundo) => primero[pedido] - segundo[pedido] || primero.id - segundo.id);
}

export function agruparProductosMenu<T extends ProductoMenu>(productos: T[]) {
  const grupos = new Map<string, { categoria: string; etiqueta: string; elementos: T[] }>();
  for (const producto of productos) {
    const grupo = grupos.get(producto.category);
    if (grupo) grupo.elementos.push(producto);
    else grupos.set(producto.category, {
      categoria: producto.category, etiqueta: producto.menuCategory.name, elementos: [producto],
    });
  }
  return [...grupos.values()];
}

export function agruparPorOrdenDelMenu<T extends ProductoMenu & { isArchived: boolean }>(productos: T[]) {
  const prioridad = new Map(productos.map((producto, indice) => [producto.id, indice]));
  // El primer producto visible determina la posición del grupo en Pedidos.
  function prioridadGrupo({ elementos }: { elementos: T[] }) {
    const primero = elementos.find((elemento) => elemento.isAvailable && !elemento.isArchived) ?? elementos[0];
    return prioridad.get(primero.id)!;
  }
  return agruparProductosMenu(productos).sort((primero, segundo) => prioridadGrupo(primero) - prioridadGrupo(segundo));
}

