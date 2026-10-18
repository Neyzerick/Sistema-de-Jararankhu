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
 * Calcula la tarifa por persona en modo cronómetro abierto según los minutos reales transcurridos
 */
export function calculatePersonPricing(elapsedMinutes: number) {
  const minutes = Math.max(0, elapsedMinutes);

  // 1ra hora (0 a 60 min, con 10 min de tolerancia hasta 70 min)
  if (minutes <= 60 + TOLERANCE_MINUTES) {
    return {
      elapsedMinutes: minutes,
      effectiveHours: 1,
      inTolerance: minutes > 60 && minutes <= 70,
      cost: 6.00,
      isAllDay: false,
    };
  }

  // 2da hora (hasta 120 + 10 = 130 min)
  if (minutes <= 120 + TOLERANCE_MINUTES) {
    return {
      elapsedMinutes: minutes,
      effectiveHours: 2,
      inTolerance: minutes > 120 && minutes <= 130,
      cost: 11.00,
      isAllDay: false,
    };
  }

  // 3ra hora (hasta 180 + 10 = 190 min)
  if (minutes <= 180 + TOLERANCE_MINUTES) {
    return {
      elapsedMinutes: minutes,
      effectiveHours: 3,
      inTolerance: minutes > 180 && minutes <= 190,
      cost: 15.00,
      isAllDay: false,
    };
  }

  // 4ta hora (hasta 240 + 10 = 250 min)
  if (minutes <= 240 + TOLERANCE_MINUTES) {
    return {
      elapsedMinutes: minutes,
      effectiveHours: 4,
      inTolerance: minutes > 240 && minutes <= 250,
      cost: 18.00,
      isAllDay: false,
    };
  }

  // 5ta hora (hasta 300 + 10 = 310 min)
  if (minutes <= 300 + TOLERANCE_MINUTES) {
    return {
      elapsedMinutes: minutes,
      effectiveHours: 5,
      inTolerance: minutes > 300 && minutes <= 310,
      cost: 21.00,
      isAllDay: false,
    };
  }

  // 6ta hora (hasta 360 + 10 = 370 min)
  if (minutes <= 360 + TOLERANCE_MINUTES) {
    return {
      elapsedMinutes: minutes,
      effectiveHours: 6,
      inTolerance: minutes > 360 && minutes <= 370,
      cost: 24.00,
      isAllDay: false,
    };
  }

  // 7ma hora (hasta 420 + 10 = 430 min)
  if (minutes <= 420 + TOLERANCE_MINUTES) {
    return {
      elapsedMinutes: minutes,
      effectiveHours: 7,
      inTolerance: minutes > 420 && minutes <= 430,
      cost: 26.00,
      isAllDay: false,
    };
  }

  // 8va hora (hasta 480 + 10 = 490 min)
  if (minutes <= 480 + TOLERANCE_MINUTES) {
    return {
      elapsedMinutes: minutes,
      effectiveHours: 8,
      inTolerance: minutes > 480 && minutes <= 490,
      cost: 28.00,
      isAllDay: false,
    };
  }

  // 9 horas en adelante -> Tarifa plana todo el día
  return {
    elapsedMinutes: minutes,
    effectiveHours: 12,
    inTolerance: false,
    cost: ALL_DAY_RATE, // 30.00
    isAllDay: true,
  };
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
