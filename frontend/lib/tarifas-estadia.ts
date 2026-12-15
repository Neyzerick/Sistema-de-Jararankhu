/**
 * Configuración valida aquí los tramos que se editan y Caja estima el precio
 * por persona. El backend fija el importe del tiempo al abrir el cobro.
 */

export interface TramoTarifario {
  id?: string;
  fromMinutes: number;
  toMinutes: number;
  price: number;
  orderIndex?: number;
}

// El formulario parte de estos tramos y Caja los usa para estimar mientras carga la versión vigente.
export const TRAMOS_INICIALES: readonly TramoTarifario[] = [
  { fromMinutes: 0, toMinutes: 66, price: 6 },
  { fromMinutes: 66, toMinutes: 76, price: 7 },
  { fromMinutes: 76, toMinutes: 86, price: 8 },
  { fromMinutes: 86, toMinutes: 96, price: 9 },
  { fromMinutes: 96, toMinutes: 106, price: 10 },
  { fromMinutes: 106, toMinutes: 126, price: 11 },
  { fromMinutes: 126, toMinutes: 136, price: 12 },
  { fromMinutes: 136, toMinutes: 146, price: 13 },
  { fromMinutes: 146, toMinutes: 156, price: 14 },
  { fromMinutes: 156, toMinutes: 186, price: 15 },
  { fromMinutes: 186, toMinutes: 196, price: 16 },
  { fromMinutes: 196, toMinutes: 206, price: 17 },
  { fromMinutes: 206, toMinutes: 246, price: 18 },
  { fromMinutes: 246, toMinutes: 306, price: 21 },
  { fromMinutes: 306, toMinutes: 366, price: 24 },
  { fromMinutes: 366, toMinutes: 426, price: 26 },
  { fromMinutes: 426, toMinutes: 486, price: 28 },
  { fromMinutes: 486, toMinutes: 1440, price: 30 },
];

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

/** Estima el precio por persona que Caja muestra antes de abrir el cobro. */
export function calcularTarifaPorMinutos(
  minutos: number,
  tarifario?: Tarifario | null,
): number {
  const m = Math.max(0, minutos);

  const tramos = tarifario?.tiers?.length ? tarifario.tiers : TRAMOS_INICIALES;
  const ordenados = [...tramos].sort((a, b) => a.fromMinutes - b.fromMinutes);
  if (m === 0) return ordenados[0].price;

  // La pantalla conserva el último precio como estimación fuera de los tramos.
  // Al abrir el cobro, el servidor comprueba la cobertura y fija el importe.
  const tramo = ordenados.find((t) => m >= t.fromMinutes && m < t.toMinutes);
  return (tramo ?? ordenados[ordenados.length - 1]).price;
}
