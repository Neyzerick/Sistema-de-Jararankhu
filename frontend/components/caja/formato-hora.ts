import { formatearHoraBolivia, obtenerEtiquetaGrupo, esVentaExterna } from '@/lib/hora-estadia';
import type { PagoTurno } from './tipos-cobro';

export function esPagoVentaExterna(pago: PagoTurno): boolean {
  return esVentaExterna(pago.stay) || /venta externa|venta_externa/i.test(pago.notes ?? '');
}

export function obtenerEtiquetaGrupoPago(pago: PagoTurno): string {
  return pago.stay
    ? obtenerEtiquetaGrupo({
      ...pago.stay,
      startTime: pago.stay.startTime ?? pago.startTime,
      isExternalSale: esPagoVentaExterna(pago),
    })
    : formatearHoraBolivia(pago.startTime, 'Grupo');
}

export const formatearHora24h = (fechaEntrada?: string | Date | null, valorAlternativo = '--:--'): string => {
  if (!fechaEntrada) return valorAlternativo;
  try {
    const d = typeof fechaEntrada === 'string' ? new Date(fechaEntrada) : fechaEntrada;
    if (isNaN(d.getTime())) return valorAlternativo;
    const horas = d.getHours().toString().padStart(2, '0');
    const minutos = d.getMinutes().toString().padStart(2, '0');
    return `${horas}:${minutos}`;
  } catch {
    return valorAlternativo;
  }
};
