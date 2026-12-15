import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';

export const checkoutStayInclude = {
  members: { orderBy: { createdAt: 'asc' } },
  orders: { include: { items: { include: { menuItem: true } } } },
  user: { select: { id: true, username: true } },
} satisfies Prisma.StayInclude;

export type CheckoutStay = Prisma.StayGetPayload<{ include: typeof checkoutStayInclude }>;

export interface PaymentQuote {
  attemptId: string;
  stayId: string;
  userId: string;
  cutoffAt: string;
  pricingSchemeId: string;
  pricingVersionName: string;
  revision: string;
  members: { id: string; totalMinutes: number; timeCost: number; endTime: string }[];
}

export function checkoutRevision(stay: CheckoutStay): string {
  // La revisión identifica lo pendiente de cobro cuando se abre la ventana.
  // Si cambian participantes, precios o unidades adeudadas, la confirmación
  // puede detectar que el detalle mostrado al cajero quedó desactualizado.
  const items = stay.orders.flatMap(({ items }) => items)
    .filter((item) => item.status !== 'CANCELADO' && !item.isPaid &&
      (!item.isComplimentary || item.upsizeQuantity > item.paidUpsizeQuantity))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((item) => [item.id, item.quantity, item.paidQuantity, item.upsizeQuantity,
      item.paidUpsizeQuantity, item.unitPrice, item.upsizeUnitPrice, item.isComplimentary]);
  // Ordenamos por identificador para que el orden de lectura en la base
  // no cambie la huella de una cuenta que sigue teniendo los mismos cargos.
  const memberIds = stay.members.filter((member) => member.paymentStatus !== 'PAGADO').map(({ id }) => id).sort();
  return createHash('sha256').update(JSON.stringify([
    stay.status, stay.paymentStatus, stay.paidAmount, stay.tvFeePaid, stay.tvFee, memberIds, items,
  ])).digest('hex');
}
