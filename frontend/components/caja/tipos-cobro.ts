import type { TipoTurnoCaja } from './tipos-turno';

export interface DetallePago {
  id: string;
  paymentId: string;
  type: 'ESTADIA' | 'PRODUCTO' | 'OTRO';
  description: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  startTime?: string | null;
  endTime?: string | null;
  totalMinutes?: number | null;
  stayMemberId?: string | null;
  orderItemId?: string | null;
}

export interface PagoTurno {
  id: string;
  shiftType?: TipoTurnoCaja | null;
  paymentNumber?: number | null;
  amount: number;
  amountCash?: number | null;
  amountQr?: number | null;
  amountReceived?: number | null;
  change?: number | null;
  method: string;
  peopleCount?: number;
  startTime?: string | null;
  endTime?: string | null;
  totalMinutes?: number | null;
  isAmountModified?: boolean | null;
  originalAmount?: number | null;
  modificationReason?: string | null;
  notes?: string | null;
  createdAt: string;
  user?: {
    id: string;
    username: string;
    email?: string;
    firstName?: string;
    lastName?: string;
  } | null;
  stay?: {
    id: string;
    clientName: string;
    startTime?: string | null;
    endTime?: string | null;
    peopleCount?: number;
    totalMinutes?: number | null;
    notes?: string | null;
    requestedHours?: number | null;
  } | null;
  details?: DetallePago[];
}
