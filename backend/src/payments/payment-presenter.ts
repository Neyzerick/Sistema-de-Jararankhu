import { Prisma } from '@prisma/client';

type PaymentWithDetails = Prisma.PaymentGetPayload<{
  include: { stay: true; details: true };
}>;

/** Convierte los Decimal de Prisma a números seguros para respuestas JSON. */
export function presentPayment<T extends PaymentWithDetails>(payment: T) {
  return {
    ...payment,
    amount: Number(payment.amount),
    amountCash: payment.amountCash ? Number(payment.amountCash) : null,
    amountQr: payment.amountQr ? Number(payment.amountQr) : null,
    amountReceived: payment.amountReceived ? Number(payment.amountReceived) : null,
    change: payment.change ? Number(payment.change) : null,
    stay: payment.stay
      ? {
          ...payment.stay,
          timeCost: payment.stay.timeCost ? Number(payment.stay.timeCost) : null,
          paidAmount: Number(payment.stay.paidAmount || 0),
        }
      : null,
    details: payment.details.map((detail) => ({
      ...detail,
      unitPrice: Number(detail.unitPrice),
      subtotal: Number(detail.subtotal),
    })),
  };
}
