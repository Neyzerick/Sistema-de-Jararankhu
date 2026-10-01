/**
 * Utilidad de tarifas y cálculo de estadias en Jararankhu Anticafé
 * Basada en el tarifario fijo oficial y regla de tolerancia de 10 min (+1 Bs / 10 min por cliente)
 */

export const FIXED_TIERS: Record<number, number> = {
  1: 6.00,
  2: 11.00,
  3: 15.00,
  4: 18.00,
  5: 21.00,
  6: 24.00,
  7: 26.00,
  8: 28.00,
  12: 30.00, // Todo el día
};

export const ALL_DAY_HOURS = 12;
export const ALL_DAY_RATE = 30.00;
export const TOLERANCE_MINUTES = 10;
export const EXTRA_RATE_PER_INTERVAL = 1.00; // 1 Bs por cada 10 min de exceso por persona
export const EXTRA_INTERVAL_MINUTES = 10;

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
}

/**
 * Calcula el costo total de una estadía según el número de personas, horas solicitadas
 * y tiempo transcurrido, aplicando la tolerancia de 10 min y recargos por exceso.
 */
export function calculateStayPricing(
  elapsedMinutes: number,
  peopleCount: number,
  requestedHours = 1,
): StayPricingBreakdown {
  const count = Math.max(1, peopleCount);
  const isAllDay = requestedHours >= 12 || requestedHours >= 9;
  const requestedMinutes = isAllDay ? 720 : requestedHours * 60;

  // Tarifa base por persona según paquete de horas
  let baseRatePerPerson = 6.00;
  if (isAllDay) {
    baseRatePerPerson = ALL_DAY_RATE;
  } else if (FIXED_TIERS[requestedHours]) {
    baseRatePerPerson = FIXED_TIERS[requestedHours];
  } else if (requestedHours >= 8) {
    baseRatePerPerson = 28.00;
  } else {
    baseRatePerPerson = Math.max(6.00, requestedHours * 6.00);
  }

  // Si eligió todo el día, tarifa plana
  if (isAllDay) {
    return {
      elapsedMinutes,
      requestedHours,
      requestedMinutes,
      isAllDay: true,
      baseRatePerPerson,
      extraMinutes: 0,
      inTolerance: false,
      isExpired: false,
      extraRatePerPerson: 0,
      costPerPerson: baseRatePerPerson,
      totalCost: baseRatePerPerson * count,
      complimentaryDrinksCount: count,
    };
  }

  const extraMinutes = Math.max(0, elapsedMinutes - requestedMinutes);
  let extraRatePerPerson = 0;
  let inTolerance = false;
  let isExpired = false;

  if (extraMinutes > 0) {
    if (extraMinutes < TOLERANCE_MINUTES) {
      // Dentro de los 10 minutos de tolerancia: no hay recargo económico
      inTolerance = true;
      extraRatePerPerson = 0;
    } else {
      // 10 minutos o más: +1 Bs por cada 10 minutos de exceso por cliente
      isExpired = true;
      const intervals = Math.floor(extraMinutes / EXTRA_INTERVAL_MINUTES);
      extraRatePerPerson = intervals * EXTRA_RATE_PER_INTERVAL;
    }
  }

  // Costo por persona con tope opcional de tarifa diaria (30 Bs)
  const costPerPerson = Math.min(ALL_DAY_RATE, baseRatePerPerson + extraRatePerPerson);
  const totalCost = Math.round(costPerPerson * count * 100) / 100;

  return {
    elapsedMinutes,
    requestedHours,
    requestedMinutes,
    isAllDay: false,
    baseRatePerPerson,
    extraMinutes,
    inTolerance,
    isExpired,
    extraRatePerPerson,
    costPerPerson,
    totalCost,
    complimentaryDrinksCount: count,
  };
}
