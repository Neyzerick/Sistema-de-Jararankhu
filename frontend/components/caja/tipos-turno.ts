import type { MedioPago } from './importes-por-medio';
import type { PagoTurno } from './tipos-cobro';

export type TipoTurnoCaja = 'MANANA' | 'TARDE';
export type FiltroTurnoCaja = 'TODOS' | TipoTurnoCaja;

export interface DatosTurnoActual {
  id: string;
  shiftType: TipoTurnoCaja;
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
    shiftType?: TipoTurnoCaja;
    type: 'INGRESO' | 'EGRESO';
    method?: MedioPago;
    amountCash?: number | null;
    amountQr?: number | null;
    amount: number;
    reason: string;
    createdAt: string;
  }>;
  payments: PagoTurno[];
}

export interface SugerenciaApertura {
  cashCarryover: number;
  closedAt: string | null;
}

export interface TurnoHistorico {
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
