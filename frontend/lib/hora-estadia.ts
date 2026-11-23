const boliviaTime = new Intl.DateTimeFormat('es-BO', {
  timeZone: 'America/La_Paz',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatBoliviaTime(value?: string | null, fallback = '--:--'): string {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : boliviaTime.format(date);
}

export function isExternalSale(stay?: {
  requestedHours?: number | null;
  notes?: string | null;
  isExternalSale?: boolean;
} | null): boolean {
  return Boolean(stay?.isExternalSale || stay?.requestedHours === 0 || stay?.notes?.includes('VENTA_EXTERNA'));
}

export function getExternalSaleReference(clientName: string): string {
  const reference = clientName.trim();
  return /^\d{1,2}:\d{2}$/.test(reference) ? '' : reference;
}

export function getGroupLabel(group: {
  status?: string;
  startTime?: string | null;
  clientName: string;
  notes?: string | null;
  requestedHours?: number | null;
  isExternalSale?: boolean;
}): string {
  const externalSale = isExternalSale(group);
  if (group.status === 'PENDIENTE') return externalSale ? 'Por confirmar' : 'Por iniciar';
  return formatBoliviaTime(group.startTime, externalSale ? 'Venta externa' : group.clientName || 'Grupo');
}
