export const EXTERNAL_SALE_MARKER = '[VENTA_EXTERNA]';

export function isExternalSale(stay?: { requestedHours?: number; notes?: string | null } | null): boolean {
  return stay?.requestedHours === 0 || Boolean(stay?.notes?.includes('VENTA_EXTERNA'));
}
