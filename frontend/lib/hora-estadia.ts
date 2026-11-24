const horaBolivia = new Intl.DateTimeFormat('es-BO', {
  timeZone: 'America/La_Paz',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatearHoraBolivia(valor?: string | null, valorAlternativo = '--:--'): string {
  if (!valor) return valorAlternativo;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? valorAlternativo : horaBolivia.format(fecha);
}

export function esVentaExterna(estadia?: {
  requestedHours?: number | null;
  notes?: string | null;
  isExternalSale?: boolean;
} | null): boolean {
  return Boolean(estadia?.isExternalSale || estadia?.requestedHours === 0 || estadia?.notes?.includes('VENTA_EXTERNA'));
}

export function obtenerReferenciaVentaExterna(nombreCliente: string): string {
  const referencia = nombreCliente.trim();
  return /^\d{1,2}:\d{2}$/.test(referencia) ? '' : referencia;
}

export function obtenerEtiquetaGrupo(grupo: {
  status?: string;
  startTime?: string | null;
  clientName: string;
  notes?: string | null;
  requestedHours?: number | null;
  isExternalSale?: boolean;
}): string {
  const ventaExterna = esVentaExterna(grupo);
  if (grupo.status === 'PENDIENTE') return ventaExterna ? 'Por confirmar' : 'Por iniciar';
  return formatearHoraBolivia(grupo.startTime, ventaExterna ? 'Venta externa' : grupo.clientName || 'Grupo');
}
