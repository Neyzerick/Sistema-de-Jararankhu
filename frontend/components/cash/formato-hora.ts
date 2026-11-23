import { formatBoliviaTime, getGroupLabel, isExternalSale } from '@/lib/hora-estadia';
import type { ShiftPaymentItem } from './tipos-cobro';

export function isExternalSalePayment(payment: ShiftPaymentItem): boolean {
  return isExternalSale(payment.stay) || /venta externa|venta_externa/i.test(payment.notes ?? '');
}

export function getPaymentGroupLabel(payment: ShiftPaymentItem): string {
  return payment.stay
    ? getGroupLabel({
      ...payment.stay,
      startTime: payment.stay.startTime ?? payment.startTime,
      isExternalSale: isExternalSalePayment(payment),
    })
    : formatBoliviaTime(payment.startTime, 'Grupo');
}

export const formatStrict24h = (dateInput?: string | Date | null, fallback = '--:--'): string => {
  if (!dateInput) return fallback;
  try {
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(d.getTime())) return fallback;
    const hours = d.getHours().toString().padStart(2, '0');
    const minutes = d.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  } catch {
    return fallback;
  }
};
