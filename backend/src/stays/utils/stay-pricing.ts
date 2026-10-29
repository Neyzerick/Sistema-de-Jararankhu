/**
 * Utilidad de tarifas y cálculo de estadías en Jararankhu Anticafé
 * Basada en el tarifario escalonado oficial por tiempo de permanencia por persona
 *
 * Precio   Rango de permanencia (t = tiempo transcurrido desde el ingreso)
 * Bs 6     00:00:00 <= t < 01:06:00  (< 66 min / 3960s)
 * Bs 7     01:06:00 <= t < 01:16:00  (< 76 min / 4560s)
 * Bs 8     01:16:00 <= t < 01:26:00  (< 86 min / 5160s)
 * Bs 9     01:26:00 <= t < 01:36:00  (< 96 min / 5760s)
 * Bs 10    01:36:00 <= t < 01:46:00  (< 106 min / 6360s)
 * Bs 11    01:46:00 <= t < 02:06:00  (< 126 min / 7560s)
 * Bs 12    02:06:00 <= t < 02:16:00  (< 136 min / 8160s)
 * Bs 13    02:16:00 <= t < 02:26:00  (< 146 min / 8760s)
 * Bs 14    02:26:00 <= t < 02:36:00  (< 156 min / 9360s)
 * Bs 15    02:36:00 <= t < 03:06:00  (< 186 min / 11160s) -> Cortesía extra: Snack o bebida
 * Bs 16    03:06:00 <= t < 03:16:00  (< 196 min / 11760s)
 * Bs 17    03:16:00 <= t < 03:26:00  (< 206 min / 12360s)
 * Bs 18    03:26:00 <= t < 04:06:00  (< 246 min / 14760s)
 * Bs 21    04:06:00 <= t < 05:06:00  (< 306 min / 18360s)
 * Bs 24    05:06:00 <= t < 06:06:00  (< 366 min / 21960s) -> Cortesía extra: Snack o bebida
 * Bs 26    06:06:00 <= t < 07:06:00  (< 426 min / 25560s)
 * Bs 28    07:06:00 <= t < 08:06:00  (< 486 min / 29160s)
 * Bs 30    t >= 08:06:00             (>= 486 min / 29160s) Todo el día
 */

export const ALL_DAY_RATE = 30.0;

export interface StayPricingBreakdown {
  elapsedMinutes: number;
  requestedHours: number;
  requestedMinutes: number;
  isAllDay: boolean;
  baseRatePerPerson: number;
  extraMinutes: number;
  inTolerance: boolean;
  isExpired: boolean;
  extraRatePerPerson: number;
  costPerPerson: number;
  totalCost: number;
  complimentaryDrinksCount: number;
  complimentaryPerks: string[];
}

/**
 * Calcula el precio exacto según los segundos transcurridos
 */
export function getPricingForSeconds(totalSeconds: number): number {
  const s = Math.max(0, totalSeconds);
  if (s < 3960) return 6; // < 01:06:00
  if (s < 4560) return 7; // < 01:16:00
  if (s < 5160) return 8; // < 01:26:00
  if (s < 5760) return 9; // < 01:36:00
  if (s < 6360) return 10; // < 01:46:00
  if (s < 7560) return 11; // < 02:06:00
  if (s < 8160) return 12; // < 02:16:00
  if (s < 8760) return 13; // < 02:26:00
  if (s < 9360) return 14; // < 02:36:00
  if (s < 11160) return 15; // < 03:06:00
  if (s < 11760) return 16; // < 03:16:00
  if (s < 12360) return 17; // < 03:26:00
  if (s < 14760) return 18; // < 04:06:00
  if (s < 18360) return 21; // < 05:06:00
  if (s < 21960) return 24; // < 06:06:00
  if (s < 25560) return 26; // < 07:06:00
  if (s < 29160) return 28; // < 08:06:00
  return 30; // >= 08:06:00 (Todo el día)
}

/**
 * Retorna el precio exacto por persona según los minutos de permanencia
 */
export function getPricingForMinutes(minutes: number): number {
  return getPricingForSeconds(minutes * 60);
}

/**
 * Retorna las notificaciones de cortesías por permanencia alcanzadas
 */
export function getComplimentaryPerksForSeconds(totalSeconds: number): string[] {
  const perks: string[] = [];
  if (totalSeconds >= 9360) {
    perks.push('🎁 Cortesía extra: Entregar 1 snack o bebida (Tarifa Bs 15)');
  }
  if (totalSeconds >= 18360) {
    perks.push('🎁 Cortesía extra adicional: Entregar 2do snack o bebida (Tarifa Bs 24)');
  }
  return perks;
}

/**
 * Retorna las cortesías ganadas según los minutos de permanencia
 */
export function getComplimentaryPerks(minutes: number): string[] {
  return getComplimentaryPerksForSeconds(minutes * 60);
}

/**
 * Calcula la tarifa por persona en modo cronómetro abierto según los minutos reales transcurridos
 */
export function calculatePersonPricing(elapsedMinutes: number) {
  const cost = getPricingForMinutes(elapsedMinutes);
  const perks = getComplimentaryPerks(elapsedMinutes);
  return {
    elapsedMinutes,
    cost,
    perks,
    isAllDay: cost >= ALL_DAY_RATE,
  };
}

/**
 * Calcula el costo total de una estadía según el número de personas y tiempo transcurrido
 */
export function calculateStayPricing(
  elapsedMinutes: number,
  peopleCount: number,
  requestedHours = 1,
): StayPricingBreakdown {
  const count = Math.max(1, peopleCount);
  const costPerPerson = getPricingForMinutes(elapsedMinutes);
  const totalCost = Math.round(costPerPerson * count * 100) / 100;
  const isAllDay = costPerPerson >= ALL_DAY_RATE;
  const complimentaryPerks = getComplimentaryPerks(elapsedMinutes);

  return {
    elapsedMinutes,
    requestedHours,
    requestedMinutes: requestedHours * 60,
    isAllDay,
    baseRatePerPerson: costPerPerson,
    extraMinutes: 0,
    inTolerance: false,
    isExpired: false,
    extraRatePerPerson: 0,
    costPerPerson,
    totalCost,
    complimentaryDrinksCount: count,
    complimentaryPerks,
  };
}
