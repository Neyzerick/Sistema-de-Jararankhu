interface MenuItemData {
  id: number;
  name: string;
  category: string;
  isComplimentary: boolean;
}

export interface ProductoCocina {
  id: string;
  orderId: string;
  menuItemId: number;
  quantity: number;
  upsizeQuantity: number;
  preparedRegularQuantity: number;
  preparedUpsizeQuantity: number;
  deliveredRegularQuantity: number;
  deliveredUpsizeQuantity: number;
  notes?: string;
  isComplimentary: boolean; // fuente de verdad: cortesía vs adicional
  status: 'PENDIENTE' | 'EN_PREPARACION' | 'LISTO' | 'ENTREGADO' | 'CANCELADO';
  menuItem: MenuItemData;
}

export interface ComandaCocina {
  id: string;
  stayId: string;
  batchNumber: number;
  sentAt: string; // ISO datetime — base del temporizador de este envío
  status: 'PENDIENTE' | 'EN_PREPARACION' | 'LISTO' | 'ENTREGADO' | 'CANCELADO';
  notes?: string;
  createdAt: string;
  updatedAt: string;
  stay: {
    id: string;
    clientName: string;
    peopleCount: number;
    requestedHours: number;
    startTime: string;
    status: string;
    notes?: string;
    user?: { id: string; username: string };
  };
  user: { id: string; username: string };
  items: ProductoCocina[];
}

export type Unidades = { regular: number; upsize: number };
