/**
 * Utilidad unificada de tarifas y cortesías en el Frontend de Jararankhu Anticafé.
 * Sincronizada con la lógica del backend (PricingService) y alimentada por el tarifario activo de PostgreSQL.
 */

export interface TramoTarifario {
  id?: string;
  fromMinutes: number;
  toMinutes: number;
  price: number;
  orderIndex?: number;
}

export interface BeneficioTarifario {
  id?: string;
  afterMinutes: number;
  description: string;
}

export interface Tarifario {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  startDate?: string | Date;
  endDate?: string | Date | null;
  allDayRate: number;
  drinksPerPerson?: number;
  tiers: TramoTarifario[];
  perks?: BeneficioTarifario[];
}


/**
 * Valida estrictamente un conjunto de tramos para asegurar contigüidad, cobertura y coherencia.
 */
export function validarTramosTarifario(
  tramos: TramoTarifario[],
): { esValido: boolean; errores: string[] } {
  const errores: string[] = [];

  if (!tramos || tramos.length === 0) {
    return { esValido: false, errores: ['El tarifario debe incluir al menos un tramo de tiempo.'] };
  }

  const ordenados = [...tramos].sort((a, b) => a.fromMinutes - b.fromMinutes);

  if (ordenados[0].fromMinutes !== 0) {
    errores.push(`El primer tramo debe iniciar en 0 min (actualmente inicia en ${ordenados[0].fromMinutes} min).`);
  }

  for (let i = 0; i < ordenados.length; i++) {
    const actual = ordenados[i];

    if (actual.fromMinutes < 0) {
      errores.push(`Tramo #${i + 1}: el minuto inicial no puede ser negativo.`);
    }

    if (actual.fromMinutes >= actual.toMinutes) {
      errores.push(
        `Tramo #${i + 1}: el inicio (${actual.fromMinutes} min) debe ser estrictamente menor al fin (${actual.toMinutes} min).`,
      );
    }

    if (actual.price < 0) {
      errores.push(`Tramo #${i + 1}: el precio no puede ser negativo.`);
    }

    if (i > 0) {
      const anterior = ordenados[i - 1];
      if (actual.fromMinutes < anterior.toMinutes) {
        errores.push(
          `Solapamiento: el tramo #${i + 1} empieza en ${actual.fromMinutes} min, pero el anterior termina en ${anterior.toMinutes} min.`,
        );
      } else if (actual.fromMinutes > anterior.toMinutes) {
        errores.push(
          `Hueco vacío: entre el tramo #${i} (${anterior.toMinutes} min) y #${i + 1} (${actual.fromMinutes} min) falta tarifa.`,
        );
      }
    }
  }

  const ultimo = ordenados[ordenados.length - 1];
  if (ultimo && ultimo.toMinutes < 480) {
    errores.push(
      `El tarifario debe cubrir hasta la jornada completa de estadía (mínimo 480 min / 8 h). El último tramo termina en ${ultimo.toMinutes} min.`,
    );
  }

  return {
    esValido: errores.length === 0,
    errores,
  };
}

/**
 * Retorna el precio exacto por persona en Bolivianos (Bs) según los minutos de permanencia.
 * Si se pasa el esquema activo de la BD, se evalúa estrictamente según dicho esquema.
 */
export function calcularTarifaPorMinutos(
  minutos: number,
  tarifario?: Tarifario | null,
): number {
  const m = Math.max(0, minutos);

  if (tarifario && tarifario.tiers && tarifario.tiers.length > 0) {
    const ordenados = [...tarifario.tiers].sort((a, b) => a.fromMinutes - b.fromMinutes);
    const ultimoTramo = ordenados[ordenados.length - 1];

    if (m === 0) {
      return ordenados[0].price;
    }

    for (const tramo of ordenados) {
      if (m >= tramo.fromMinutes && m < tramo.toMinutes) {
        return tramo.price;
      }
    }

    if (m >= ultimoTramo.fromMinutes) {
      return ultimoTramo.price;
    }

    return ultimoTramo.price;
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


/**
 * Retorna las cortesías ganadas según los minutos de permanencia y las reglas del tarifario activo.
 */
export function obtenerCortesiasTarifario(
  minutos: number,
  tarifario?: Tarifario | null,
): string[] {
  const m = Math.max(0, minutos);

  if (tarifario && tarifario.perks && tarifario.perks.length > 0) {
    return tarifario.perks
      .filter((p) => m >= p.afterMinutes)
      .map((p) => p.description);
  }

  const beneficios: string[] = [];
  if (m >= 156) {
    beneficios.push('🎁 Cortesía extra: Entregar 1 snack o bebida (Tarifa Bs 15)');
  }
  if (m >= 306) {
    beneficios.push('🎁 Cortesía extra adicional: Entregar 2do snack o bebida (Tarifa Bs 24)');
  }
  return beneficios;
}
