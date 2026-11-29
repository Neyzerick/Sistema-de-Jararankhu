import type { Destino, ProductoMenu, SeccionMenu } from '@/lib/catalogo';

export type DatosProductoMenu = ProductoMenu;

export interface DatosProductoPedido {
  id: string;
  orderId: string;
  menuItemId: number;
  quantity: number;
  upsizeQuantity: number;
  upsizeUnitPrice: number;
  unitPrice: number | string;
  destination: Destino;
  preparedRegularQuantity: number;
  preparedUpsizeQuantity: number;
  deliveredRegularQuantity: number;
  deliveredUpsizeQuantity: number;
  notes?: string;
  isComplimentary: boolean;
  yapaMemberId?: string | null;
  yapaAfterMinutes?: number | null;
  status: string;
  menuItem: Omit<DatosProductoMenu, 'menuCategory'>;
}

export function seccionDelItem(elemento: Pick<DatosProductoPedido, 'yapaMemberId' | 'isComplimentary'>): SeccionMenu {
  return elemento.yapaMemberId ? 'YAPA' : elemento.isComplimentary ? 'CORTESIA' : 'ADICIONAL';
}

export interface DatosPedido {
  id: string;
  stayId: string;
  batchNumber: number;
  sentAt?: string | null;
  status: string;
  notes?: string;
  user: { id: string; username: string };
  items: DatosProductoPedido[];
}

export interface GrupoActivo {
  paymentStatus?: string;
  id: string;             // stayId
  clientName: string;
  peopleCount: number;
  requestedHours: number;
  startTime: string;
  status: string;
  notes?: string | null;
  attendedBy: { id: string; username: string };
  order: DatosPedido | null;       // batch PENDIENTE actual (no enviado)
  orders: DatosPedido[];           // todos los batches
  pendingComplimentary: boolean;
  yapaMembers?: { id: string; slots: { afterMinutes: number; availableAt: string }[] }[];
}

export interface EdicionProducto {
  quantity: number;
  upsizeQuantity: number;
  notes: string;
}
