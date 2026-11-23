import type { Destination, MenuProduct } from '@/lib/catalogo';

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
  status: string;
  menuItem: Omit<MenuItemData, 'menuCategory'>;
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
}

export interface EdicionProducto {
  quantity: number;
  upsizeQuantity: number;
  notes: string;
}
