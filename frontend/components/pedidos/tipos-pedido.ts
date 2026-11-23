import type { Destination, MenuProduct, MenuSection } from '@/lib/catalogo';

export type MenuItemData = MenuProduct;

export interface OrderItemData {
  id: string;
  orderId: string;
  menuItemId: number;
  quantity: number;
  upsizeQuantity: number;
  upsizeUnitPrice: number;
  unitPrice: number | string;
  destination: Destination;
  preparedRegularQuantity: number;
  preparedUpsizeQuantity: number;
  deliveredRegularQuantity: number;
  deliveredUpsizeQuantity: number;
  notes?: string;
  isComplimentary: boolean;
  yapaMemberId?: string | null;
  yapaAfterMinutes?: number | null;
  status: string;
  menuItem: Omit<MenuItemData, 'menuCategory'>;
}

export function seccionDelItem(item: Pick<OrderItemData, 'yapaMemberId' | 'isComplimentary'>): MenuSection {
  return item.yapaMemberId ? 'YAPA' : item.isComplimentary ? 'CORTESIA' : 'ADICIONAL';
}

export interface OrderData {
  id: string;
  stayId: string;
  batchNumber: number;
  sentAt?: string | null;
  status: string;
  notes?: string;
  user: { id: string; username: string };
  items: OrderItemData[];
}

export interface ActiveGroupData {
  id: string;             // stayId
  clientName: string;
  peopleCount: number;
  requestedHours: number;
  startTime: string;
  status: string;
  notes?: string | null;
  attendedBy: { id: string; username: string };
  order: OrderData | null;       // batch PENDIENTE actual (no enviado)
  orders: OrderData[];           // todos los batches
  pendingComplimentary: boolean;
  yapaMembers?: { id: string; slots: { afterMinutes: number; availableAt: string }[] }[];
}

export interface EdicionProducto {
  quantity: number;
  upsizeQuantity: number;
  notes: string;
}
