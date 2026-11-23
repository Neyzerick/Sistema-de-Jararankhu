export const MENU_SECTIONS = {
  CORTESIA: { label: 'Cortesía', flag: 'isComplimentary', order: 'complimentaryOrder' },
  ADICIONAL: { label: 'Adicional', flag: 'isAdditional', order: 'additionalOrder' },
  YAPA: { label: 'Yapa', flag: 'isYapa', order: 'yapaOrder' },
} as const;

export type MenuSection = keyof typeof MENU_SECTIONS;
export const menuSections = Object.keys(MENU_SECTIONS) as MenuSection[];

export const DESTINATIONS = {
  COCINA: 'Cocina',
  ENTREGA_DIRECTA: 'Entrega directa',
} as const;
export type Destination = keyof typeof DESTINATIONS;

export interface CategoriaMenu {
  id: string;
  name: string;
  isArchived: boolean;
  canDelete: boolean;
}

export interface MenuProduct {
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
  destination: Destination;
  complimentaryOrder: number;
  additionalOrder: number;
  yapaOrder: number;
}

export function productsBySection<T extends MenuProduct>(products: T[], section: MenuSection) {
  const { flag, order } = MENU_SECTIONS[section];
  return products.filter((product) => product[flag])
    .sort((first, second) => first[order] - second[order] || first.id - second.id);
}

export function groupMenuProducts<T extends MenuProduct>(products: T[]) {
  const groups = new Map<string, { category: string; label: string; items: T[] }>();
  for (const product of products) {
    const group = groups.get(product.category);
    if (group) group.items.push(product);
    else groups.set(product.category, {
      category: product.category, label: product.menuCategory.name, items: [product],
    });
  }
  return [...groups.values()];
}

export function agruparPorOrdenDelMenu<T extends MenuProduct & { isArchived: boolean }>(products: T[]) {
  const rank = new Map(products.map((product, index) => [product.id, index]));
  // El primer producto visible determina la posición del grupo en Pedidos.
  function groupRank({ items }: { items: T[] }) {
    const first = items.find((item) => item.isAvailable && !item.isArchived) ?? items[0];
    return rank.get(first.id)!;
  }
  return groupMenuProducts(products).sort((first, second) => groupRank(first) - groupRank(second));
}

