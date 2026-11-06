/**
 * Utilidad unificada de tarifas y cortesías en el Frontend de Jararankhu Anticafé.
 * Sincronizada con la lógica del backend (PricingService) y alimentada por el tarifario activo de PostgreSQL.
 */

export interface PricingTierModel {
  id?: string;
  fromMinutes: number;
  toMinutes: number;
  price: number;
  orderIndex?: number;
}

export interface PricingPerkModel {
  id?: string;
  afterMinutes: number;
  description: string;
}

export interface PricingSchemeModel {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  startDate?: string | Date;
  endDate?: string | Date | null;
  allDayRate: number;
  drinksPerPerson?: number;
  tiers: PricingTierModel[];
  perks?: PricingPerkModel[];
}

export const FALLBACK_ALL_DAY_RATE = 30.0;

/**
 * Valida estrictamente un conjunto de tramos para asegurar contigüidad, cobertura y coherencia.
 */
export function validatePricingTiers(
  tiers: PricingTierModel[],
  allDayRate = 30,
): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!tiers || tiers.length === 0) {
    return { isValid: false, errors: ['El tarifario debe incluir al menos un tramo de tiempo.'] };
  }

  const sorted = [...tiers].sort((a, b) => a.fromMinutes - b.fromMinutes);

  if (sorted[0].fromMinutes !== 0) {
    errors.push(`El primer tramo debe iniciar en 0 min (actualmente inicia en ${sorted[0].fromMinutes} min).`);
  }

  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];

    if (cur.fromMinutes < 0) {
      errors.push(`Tramo #${i + 1}: el minuto inicial no puede ser negativo.`);
    }

    if (cur.fromMinutes >= cur.toMinutes) {
      errors.push(
        `Tramo #${i + 1}: el inicio (${cur.fromMinutes} min) debe ser estrictamente menor al fin (${cur.toMinutes} min).`,
      );
    }

    if (cur.price < 0) {
      errors.push(`Tramo #${i + 1}: el precio no puede ser negativo.`);
    }

    if (i > 0) {
      const prev = sorted[i - 1];
      if (cur.fromMinutes < prev.toMinutes) {
        errors.push(
          `Solapamiento: el tramo #${i + 1} empieza en ${cur.fromMinutes} min, pero el anterior termina en ${prev.toMinutes} min.`,
        );
      } else if (cur.fromMinutes > prev.toMinutes) {
        errors.push(
          `Hueco vacío: entre el tramo #${i} (${prev.toMinutes} min) y #${i + 1} (${cur.fromMinutes} min) falta tarifa.`,
        );
      }
    }
  }

  const last = sorted[sorted.length - 1];
  if (last && last.toMinutes < 480) {
    errors.push(
      `El tarifario debe cubrir hasta la jornada completa de estadía (mínimo 480 min / 8 h). El último tramo termina en ${last.toMinutes} min.`,
    );
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Retorna el precio exacto por persona en Bolivianos (Bs) según los minutos de permanencia.
 * Si se pasa el esquema activo de la BD, se evalúa estrictamente según dicho esquema.
 */
export function getPricingForMinutes(
  minutes: number,
  scheme?: PricingSchemeModel | null,
): number {
  const m = Math.max(0, minutes);

  if (scheme && scheme.tiers && scheme.tiers.length > 0) {
    const sorted = [...scheme.tiers].sort((a, b) => a.fromMinutes - b.fromMinutes);
    const lastTier = sorted[sorted.length - 1];

    if (m === 0) {
      return sorted[0].price;
    }

    for (const tier of sorted) {
      if (m >= tier.fromMinutes && m < tier.toMinutes) {
        return tier.price;
      }
    }

    if (m >= lastTier.fromMinutes) {
      return lastTier.price;
    }

    return lastTier.price;
  }

  // Fallback si aún no carga el esquema desde el servidor
  if (m < 66) return 6;
  if (m < 76) return 7;
  if (m < 86) return 8;
  if (m < 96) return 9;
  if (m < 106) return 10;
  if (m < 126) return 11;
  if (m < 136) return 12;
  if (m < 146) return 13;
  if (m < 156) return 14;
  if (m < 186) return 15;
  if (m < 196) return 16;
  if (m < 206) return 17;
  if (m < 246) return 18;
  if (m < 306) return 21;
  if (m < 366) return 24;
  if (m < 426) return 26;
  if (m < 486) return 28;
  return 30;
}

export function getPricingForSeconds(totalSeconds: number, scheme?: PricingSchemeModel | null): number {
  return getPricingForMinutes(Math.floor(totalSeconds / 60), scheme);
}

/**
 * Retorna las cortesías ganadas según los minutos de permanencia y las reglas del tarifario activo.
 */
export function getComplimentaryPerks(
  minutes: number,
  scheme?: PricingSchemeModel | null,
): string[] {
  const m = Math.max(0, minutes);

  if (scheme && scheme.perks && scheme.perks.length > 0) {
    return scheme.perks
      .filter((p) => m >= p.afterMinutes)
      .map((p) => p.description);
  }

  const perks: string[] = [];
  if (m >= 156) {
    perks.push('🎁 Cortesía extra: Entregar 1 snack o bebida (Tarifa Bs 15)');
  }
  if (m >= 306) {
    perks.push('🎁 Cortesía extra adicional: Entregar 2do snack o bebida (Tarifa Bs 24)');
  }
  return perks;
}
