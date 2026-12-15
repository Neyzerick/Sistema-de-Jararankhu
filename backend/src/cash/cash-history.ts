import { BadRequestException } from '@nestjs/common';

/** Aplica la misma ventana de consulta a los movimientos de caja y a los cobros. */
export function cashHistoryQuery(
  limit: number, offset: number, filters: { date?: string; shiftType?: string }, isAdmin: boolean,
) {
  const todayBolivia = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  // Para el cajero, el día civil de Bolivia prevalece sobre la fecha solicitada.
  const effectiveDate = isAdmin ? (filters.date || undefined) : todayBolivia;
  const effectiveShiftType = filters.shiftType;

  const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 100) : 50;
  const safeOffset = Number.isFinite(offset) ? Math.max(Math.trunc(offset), 0) : 0;
  const where: {
    createdAt?: { gte: Date; lt: Date };
    cashShift?: { is: { shiftType: 'MANANA' | 'TARDE' } };
  } = {};

  if (effectiveDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      throw new BadRequestException('La fecha debe tener el formato AAAA-MM-DD');
    }
    const [year, month, day] = effectiveDate.split('-').map(Number);
    // Date normaliza días inexistentes. Comparar los campos detecta fechas como el 31 de abril.
    const validationDate = new Date(Date.UTC(year, month - 1, day));
    if (
      validationDate.getUTCFullYear() !== year ||
      validationDate.getUTCMonth() !== month - 1 ||
      validationDate.getUTCDate() !== day
    ) {
      throw new BadRequestException('La fecha indicada no es válida');
    }
    // Desde medianoche boliviana hasta el comienzo del día siguiente, que queda excluido.
    const start = new Date(`${effectiveDate}T00:00:00.000-04:00`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    where.createdAt = { gte: start, lt: end };
  }

  if (effectiveShiftType) {
    if (effectiveShiftType !== 'MANANA' && effectiveShiftType !== 'TARDE') {
      throw new BadRequestException('El turno debe ser MANANA o TARDE');
    }
    where.cashShift = { is: { shiftType: effectiveShiftType } };
  }

  return { where, safeLimit, safeOffset };
}
