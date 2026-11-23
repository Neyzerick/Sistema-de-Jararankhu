import type { CashMethod } from './importes-por-medio';
import type { ShiftPaymentItem } from './tipos-cobro';

export interface CurrentShiftData {
  id: string;
  shiftType: 'MANANA' | 'TARDE';
  status: 'ABIERTO' | 'CERRADO';
  openedAt: string;
  initialCash: number;
  expectedCash: number;
  qrBalance: number;
  canEditInitialCash: boolean;
  actualCash: number | null;
  difference: number | null;
  totalSales: number;
  totalCashSales: number;
  totalQrSales: number;
  totalCashIn: number;
  totalCashOut: number;
  totalQrIn: number;
  totalQrOut: number;
  totalIngresos?: number;
  totalEgresos?: number;
  openedBy?: {
    username: string;
    email: string;
  };
  movements: Array<{
    id: string;
    type: 'INGRESO' | 'EGRESO';
    method?: CashMethod;
    amountCash?: number | null;
    amountQr?: number | null;
    amount: number;
    reason: string;
    createdAt: string;
  }>;
  payments: ShiftPaymentItem[];
}

export interface OpeningSuggestion {
  cashCarryover: number;
  closedAt: string | null;
}

export interface ShiftHistoryItem {
  id: string;
  shiftType: 'MANANA' | 'TARDE';
  status: 'ABIERTO' | 'CERRADO';
  openedAt: string;
  closedAt: string | null;
  initialCash: number;
  expectedCash: number | null;
  actualCash: number | null;
  difference: number | null;
  attendedPeople: number;
  cashCarryover: number;
  totalQr: number | null;
  openedBy?: { username: string } | null;
  closedBy?: { username: string } | null;
}
