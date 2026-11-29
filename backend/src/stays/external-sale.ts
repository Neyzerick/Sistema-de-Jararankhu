import type { Prisma } from '@prisma/client';

export const EXTERNAL_SALE_MARKER = '[VENTA_EXTERNA]';

export const paidExternalSaleAwaitingDelivery = {
  paymentStatus: 'PAGADO',
  status: { in: ['ACTIVA', 'FINALIZADA'] },
  OR: [{ requestedHours: 0 }, { notes: { contains: 'VENTA_EXTERNA' } }],
  orders: { some: { sentAt: { not: null }, status: { in: ['EN_PREPARACION', 'LISTO'] } } },
} satisfies Prisma.StayWhereInput;

export function isExternalSale(stay?: { requestedHours?: number; notes?: string | null } | null): boolean {
  return stay?.requestedHours === 0 || Boolean(stay?.notes?.includes('VENTA_EXTERNA'));
}
