import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '@prisma/client';

export interface TierInput {
  fromMinutes: number;
  toMinutes: number;
  price: number;
  orderIndex?: number;
}


export interface SchemeWithDetails {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  startDate: Date;
  endDate: Date | null;
  allDayRate: number;
  drinksPerPerson: number;
  upsizePrice: number;
  tiers: Array<{
    id?: string;
    fromMinutes: number;
    toMinutes: number;
    price: number;
    orderIndex: number;
  }>;
  perks: Array<{
    id?: string;
    afterMinutes: number;
    description: string;
  }>;
}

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
  pricingSchemeId: string;
  pricingSchemeName: string;
}

@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Valida estrictamente la consistencia de los tramos de un tarifario:
   * 1. Al menos un tramo.
   * 2. El primer tramo debe iniciar en 0 minutos.
   * 3. Cada tramo debe cumplir fromMinutes < toMinutes.
   * 4. Precios no negativos.
   * 5. Contigüidad estricta: tiers[i].fromMinutes === tiers[i-1].toMinutes (sin huecos ni solapamientos).
   * 6. El tramo final debe alcanzar o cubrir hasta la tarifa de día completo (>= 480 min o 1440 min).
   */
  validateTiers(tiers: TierInput[], _allDayRate?: number): void {
    if (!tiers || tiers.length === 0) {
      throw new BadRequestException('El tarifario debe incluir al menos un tramo de tiempo.');
    }

    // Ordenar una copia por fromMinutes ascendente
    const sorted = [...tiers].sort((a, b) => a.fromMinutes - b.fromMinutes);

    if (sorted[0].fromMinutes !== 0) {
      throw new BadRequestException(
        `El primer tramo debe iniciar exactamente en 0 minutos. Comienza en ${sorted[0].fromMinutes} min.`,
      );
    }

    for (let i = 0; i < sorted.length; i++) {
      const current = sorted[i];

      if (current.fromMinutes < 0) {
        throw new BadRequestException(
          `El tramo #${i + 1} tiene un valor de inicio negativo (${current.fromMinutes} min).`,
        );
      }

      if (current.fromMinutes >= current.toMinutes) {
        throw new BadRequestException(
          `El tramo #${i + 1} (${current.fromMinutes} a ${current.toMinutes} min) es inválido: el minuto inicial debe ser estrictamente menor al minuto final.`,
        );
      }

      if (current.price < 0) {
        throw new BadRequestException(
          `El tramo #${i + 1} tiene un precio negativo (${current.price} Bs).`,
        );
      }

      if (i > 0) {
        const prev = sorted[i - 1];
        if (current.fromMinutes < prev.toMinutes) {
          throw new BadRequestException(
            `Solapamiento detectado: el tramo #${i + 1} inicia en ${current.fromMinutes} min, pero el tramo anterior termina en ${prev.toMinutes} min.`,
          );
        }
        if (current.fromMinutes > prev.toMinutes) {
          throw new BadRequestException(
            `Hueco detectado en el tarifario: existe un vacío no cubierto entre ${prev.toMinutes} min y ${current.fromMinutes} min.`,
          );
        }
      }
    }

    const lastTier = sorted[sorted.length - 1];
    // Debe cubrir al menos un rango suficiente de jornada (mínimo 480 minutos = 8 horas)
    if (lastTier.toMinutes < 480) {
      throw new BadRequestException(
        `El tarifario debe cubrir hasta la jornada completa de estadía (mínimo 480 min / 8 horas). El último tramo finaliza en ${lastTier.toMinutes} min.`,
      );
    }
  }

  async getYapaThresholds(tx: Prisma.TransactionClient) {
    const scheme = await tx.pricingScheme.findFirst({
      where: { isActive: true },
      orderBy: [{ startDate: 'desc' }, { id: 'asc' }],
      select: { perks: { select: { afterMinutes: true }, orderBy: { afterMinutes: 'asc' } } },
    });
    return [...new Set(scheme?.perks.map(({ afterMinutes }) => afterMinutes) ?? [])];
  }

  /**
   * Obtiene el tarifario activo desde PostgreSQL con sus tramos y cortesías.
   * Si no existe ninguno activo, arroja NotFoundException para bloquear cobros no parametrizados.
   */
  async getActivePricingScheme(
    tx?: Prisma.TransactionClient | PrismaService,
  ): Promise<SchemeWithDetails> {
    const client = tx || this.prisma;

    const active = await client.pricingScheme.findFirst({
      where: { isActive: true },
      include: {
        tiers: {
          orderBy: { orderIndex: 'asc' },
        },
        perks: {
          orderBy: { afterMinutes: 'asc' },
        },
      },
    });

    if (!active) {
      throw new NotFoundException(
        'No existe ningún tarifario activo configurado en el sistema. Configure y active un tarifario antes de calcular o cobrar estadías.',
      );
    }

    if (!active.tiers || active.tiers.length === 0) {
      throw new BadRequestException(
        `El tarifario activo "${active.name}" no tiene tramos de precios configurados.`,
      );
    }

    return {
      id: active.id,
      name: active.name,
      description: active.description,
      isActive: active.isActive,
      startDate: active.startDate,
      endDate: active.endDate,
      allDayRate: Number(active.allDayRate),
      drinksPerPerson: active.drinksPerPerson,
      upsizePrice: Number(active.upsizePrice),
      tiers: active.tiers.map((t) => ({
        id: t.id,
        fromMinutes: t.fromMinutes,
        toMinutes: t.toMinutes,
        price: Number(t.price),
        orderIndex: t.orderIndex,
      })),
      perks: active.perks.map((p) => ({
        id: p.id,
        afterMinutes: p.afterMinutes,
        description: p.description,
      })),
    };
  }

  /**
   * Calcula el precio exacto por persona según los minutos transcurridos y el tarifario provisto.
   * Si no hay un tramo que cubra el tiempo, arroja BadRequestException; nunca inventa un precio.
   */
  getPriceForMinutes(minutes: number, scheme: SchemeWithDetails): number {
    if (minutes < 0) {
      throw new BadRequestException(`Tiempo de estadía inválido: ${minutes} minutos.`);
    }

    const sortedTiers = [...scheme.tiers].sort((a, b) => a.fromMinutes - b.fromMinutes);
    const lastTier = sortedTiers[sortedTiers.length - 1];

    // Para t = 0 min, entra al primer tramo
    if (minutes === 0) {
      return sortedTiers[0].price;
    }

    // Regla de Jararankhu: los tramos son [fromMinutes, toMinutes)
    // Ej: 0..66 min (<66) cuesta 6 Bs, 66..76 (<76) cuesta 7 Bs.
    for (const tier of sortedTiers) {
      if (minutes >= tier.fromMinutes && minutes < tier.toMinutes) {
        return tier.price;
      }
    }

    // Si alcanza o supera el inicio del último tramo (tarifa de día completo)
    if (minutes >= lastTier.fromMinutes) {
      // Si está dentro de la cobertura del último tramo o es día completo
      if (minutes <= lastTier.toMinutes) {
        return lastTier.price;
      }
      // Si supera el toMinutes del último tramo pero el precio ya es la tarifa de día completo
      if (lastTier.price >= scheme.allDayRate) {
        return lastTier.price;
      }
    }

    throw new BadRequestException(
      `No existe una tarifa configurada en el tarifario activo ("${scheme.name}") para ${minutes} minutos de estadía. El rango máximo configurado es ${lastTier.toMinutes} min.`,
    );
  }

  /**
   * Obtiene las cortesías acumuladas según los minutos de permanencia y las reglas del tarifario.
   */
  getPerksForMinutes(minutes: number, perks: SchemeWithDetails['perks']): string[] {
    if (!perks || perks.length === 0) return [];
    return perks
      .filter((p) => minutes >= p.afterMinutes)
      .map((p) => p.description);
  }

  /**
   * Calcula el desglose unificado de costos de una estadía completa por tiempo y personas.
   */
  calculateStayPricing(
    elapsedMinutes: number,
    peopleCount: number,
    scheme: SchemeWithDetails,
    requestedHours = 1,
  ): StayPricingBreakdown {
    const count = Math.max(1, peopleCount);
    const costPerPerson = this.getPriceForMinutes(elapsedMinutes, scheme);
    const totalCost = Math.round(costPerPerson * count * 100) / 100;
    const isAllDay = costPerPerson >= scheme.allDayRate;
    const complimentaryPerks = this.getPerksForMinutes(elapsedMinutes, scheme.perks);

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
      complimentaryDrinksCount: count * (scheme.drinksPerPerson || 1),
      complimentaryPerks,
      pricingSchemeId: scheme.id,
      pricingSchemeName: scheme.name,
    };
  }
}
