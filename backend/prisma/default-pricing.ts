/**
 * Datos iniciales del tarifario oficial.
 *
 * Este archivo es la única fuente de verdad para crear una base nueva con
 * `prisma migrate reset`. El sistema operativo puede crear nuevas versiones
 * desde Configuración, pero nunca debe depender del arranque de NestJS para
 * tener su primer tarifario válido.
 */
export const DEFAULT_PRICING_SCHEME = {
  name: 'Tarifario Oficial Jararankhu',
  description: 'Tarifario base escalonado por tiempo de estadía en sala',
  allDayRate: 30.0,
  drinksPerPerson: 1,
  tiers: [
    { fromMinutes: 0, toMinutes: 66, price: 6, orderIndex: 1 },
    { fromMinutes: 66, toMinutes: 76, price: 7, orderIndex: 2 },
    { fromMinutes: 76, toMinutes: 86, price: 8, orderIndex: 3 },
    { fromMinutes: 86, toMinutes: 96, price: 9, orderIndex: 4 },
    { fromMinutes: 96, toMinutes: 106, price: 10, orderIndex: 5 },
    { fromMinutes: 106, toMinutes: 126, price: 11, orderIndex: 6 },
    { fromMinutes: 126, toMinutes: 136, price: 12, orderIndex: 7 },
    { fromMinutes: 136, toMinutes: 146, price: 13, orderIndex: 8 },
    { fromMinutes: 146, toMinutes: 156, price: 14, orderIndex: 9 },
    { fromMinutes: 156, toMinutes: 186, price: 15, orderIndex: 10 },
    { fromMinutes: 186, toMinutes: 196, price: 16, orderIndex: 11 },
    { fromMinutes: 196, toMinutes: 206, price: 17, orderIndex: 12 },
    { fromMinutes: 206, toMinutes: 246, price: 18, orderIndex: 13 },
    { fromMinutes: 246, toMinutes: 306, price: 21, orderIndex: 14 },
    { fromMinutes: 306, toMinutes: 366, price: 24, orderIndex: 15 },
    { fromMinutes: 366, toMinutes: 426, price: 26, orderIndex: 16 },
    { fromMinutes: 426, toMinutes: 486, price: 28, orderIndex: 17 },
    { fromMinutes: 486, toMinutes: 1440, price: 30, orderIndex: 18 },
  ],
  perks: [
    { afterMinutes: 156, description: '🎁 Cortesía extra: 1 snack o bebida (Tarifa Bs 15)' },
    { afterMinutes: 306, description: '🎁 Cortesía extra adicional: 2do snack o bebida (Tarifa Bs 24)' },
  ],
} as const;
