import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PricingService, TierInput, SchemeWithDetails } from './pricing.service.js';
import { DEFAULT_PRICING_SCHEME } from '../../prisma/default-pricing.js';

describe('PricingService', () => {
  let pricingService: PricingService;
  let mockPrisma: any;

  const validTiers: TierInput[] = [
    { fromMinutes: 0, toMinutes: 66, price: 6, orderIndex: 1 },
    { fromMinutes: 66, toMinutes: 76, price: 7, orderIndex: 2 },
    { fromMinutes: 76, toMinutes: 156, price: 14, orderIndex: 3 },
    { fromMinutes: 156, toMinutes: 486, price: 28, orderIndex: 4 },
    { fromMinutes: 486, toMinutes: 1440, price: 30, orderIndex: 5 },
  ];

  const validScheme: SchemeWithDetails = {
    id: 'scheme-2026',
    name: 'Tarifario Oficial 2026',
    description: 'Tarifario activo de prueba',
    isActive: true,
    startDate: new Date('2026-01-01'),
    endDate: null,
    allDayRate: 30.0,
    drinksPerPerson: 1,
    tiers: validTiers.map((t, idx) => ({ ...t, id: `tier-${idx + 1}`, orderIndex: idx + 1 })),
    perks: [
      { id: 'perk-1', afterMinutes: 156, description: '🎁 1 snack o bebida' },
      { id: 'perk-2', afterMinutes: 306, description: '🎁 2do snack o bebida' },
    ],
  };

  beforeEach(() => {
    mockPrisma = {
      pricingScheme: {
        findFirst: vi.fn(),
      },
    };
    pricingService = new PricingService(mockPrisma);
  });

  // ─── 1. VALIDACIÓN DE TRAMOS ─────────────────────────────────────────────
  describe('validateTiers', () => {
    it('acepta el tarifario oficial que se crea en una base reseteada', () => {
      expect(() =>
        pricingService.validateTiers(
          [...DEFAULT_PRICING_SCHEME.tiers],
          DEFAULT_PRICING_SCHEME.allDayRate,
        ),
      ).not.toThrow();
    });

    it('debe aceptar tramos válidos, ordenados, contiguos y que inicien en 0', () => {
      expect(() => pricingService.validateTiers(validTiers, 30)).not.toThrow();
    });

    it('debe rechazar si la lista de tramos está vacía', () => {
      expect(() => pricingService.validateTiers([], 30)).toThrow(BadRequestException);
    });

    it('debe rechazar si el primer tramo no inicia en 0 minutos', () => {
      const invalid = [
        { fromMinutes: 10, toMinutes: 66, price: 6, orderIndex: 1 },
        { fromMinutes: 66, toMinutes: 500, price: 30, orderIndex: 2 },
      ];
      expect(() => pricingService.validateTiers(invalid, 30)).toThrow(
        /primer tramo debe iniciar exactamente en 0 minutos/,
      );
    });

    it('debe rechazar si un tramo tiene fromMinutes >= toMinutes', () => {
      const invalid = [
        { fromMinutes: 0, toMinutes: 60, price: 6, orderIndex: 1 },
        { fromMinutes: 60, toMinutes: 50, price: 10, orderIndex: 2 },
        { fromMinutes: 60, toMinutes: 500, price: 30, orderIndex: 3 },
      ];
      expect(() => pricingService.validateTiers(invalid, 30)).toThrow(
        /minuto inicial debe ser estrictamente menor/,
      );
    });

    it('debe rechazar si un tramo tiene precio negativo', () => {
      const invalid = [
        { fromMinutes: 0, toMinutes: 60, price: -5, orderIndex: 1 },
        { fromMinutes: 60, toMinutes: 500, price: 30, orderIndex: 2 },
      ];
      expect(() => pricingService.validateTiers(invalid, 30)).toThrow(/precio negativo/);
    });

    it('debe rechazar si hay un hueco sin cubrir entre tramos', () => {
      const invalidWithGap = [
        { fromMinutes: 0, toMinutes: 60, price: 6, orderIndex: 1 },
        // Hueco entre 60 y 70
        { fromMinutes: 70, toMinutes: 500, price: 30, orderIndex: 2 },
      ];
      expect(() => pricingService.validateTiers(invalidWithGap, 30)).toThrow(
        /Hueco detectado en el tarifario/,
      );
    });

    it('debe rechazar si hay solapamiento entre tramos', () => {
      const invalidWithOverlap = [
        { fromMinutes: 0, toMinutes: 60, price: 6, orderIndex: 1 },
        // Solapamiento: inicia en 50 cuando el anterior termina en 60
        { fromMinutes: 50, toMinutes: 500, price: 30, orderIndex: 2 },
      ];
      expect(() => pricingService.validateTiers(invalidWithOverlap, 30)).toThrow(
        /Solapamiento detectado/,
      );
    });

    it('debe rechazar si el último tramo no cubre al menos 480 minutos (jornada completa)', () => {
      const shortScheme = [
        { fromMinutes: 0, toMinutes: 60, price: 6, orderIndex: 1 },
        { fromMinutes: 60, toMinutes: 120, price: 12, orderIndex: 2 },
      ];
      expect(() => pricingService.validateTiers(shortScheme, 30)).toThrow(
        /cubrir hasta la jornada completa/,
      );
    });
  });

  // ─── 2. CÁLCULO POR TIEMPO ───────────────────────────────────────────────
  describe('getPriceForMinutes', () => {
    it('debe retornar la tarifa del primer tramo para t = 0 min', () => {
      expect(pricingService.getPriceForMinutes(0, validScheme)).toBe(6);
    });

    it('debe retornar la tarifa correcta en minutos intermedios según los tramos', () => {
      expect(pricingService.getPriceForMinutes(30, validScheme)).toBe(6); // 0..66
      expect(pricingService.getPriceForMinutes(65, validScheme)).toBe(6); // < 66
      expect(pricingService.getPriceForMinutes(66, validScheme)).toBe(7); // 66..76
      expect(pricingService.getPriceForMinutes(75, validScheme)).toBe(7); // < 76
      expect(pricingService.getPriceForMinutes(76, validScheme)).toBe(14); // 76..156
      expect(pricingService.getPriceForMinutes(150, validScheme)).toBe(14); // < 156
      expect(pricingService.getPriceForMinutes(200, validScheme)).toBe(28); // 156..486
    });

    it('debe retornar la tarifa de día completo para permanencias que alcancen o superen el tramo final', () => {
      expect(pricingService.getPriceForMinutes(486, validScheme)).toBe(30);
      expect(pricingService.getPriceForMinutes(600, validScheme)).toBe(30);
      expect(pricingService.getPriceForMinutes(1440, validScheme)).toBe(30);
      expect(pricingService.getPriceForMinutes(1500, validScheme)).toBe(30);
    });

    it('debe bloquear con error explícito si los minutos son negativos', () => {
      expect(() => pricingService.getPriceForMinutes(-10, validScheme)).toThrow(
        BadRequestException,
      );
    });

    it('debe bloquear con error claro si no existe un tramo para el tiempo cobrado y no llega a día completo', () => {
      const incompleteScheme: SchemeWithDetails = {
        ...validScheme,
        allDayRate: 50.0,
        tiers: [
          { id: '1', fromMinutes: 0, toMinutes: 60, price: 6, orderIndex: 1 },
          { id: '2', fromMinutes: 60, toMinutes: 120, price: 12, orderIndex: 2 },
        ],
      };
      expect(() => pricingService.getPriceForMinutes(130, incompleteScheme)).toThrow(
        /No existe una tarifa configurada en el tarifario activo/,
      );
    });
  });

  // ─── 3. REGLAS DE CORTESÍAS ──────────────────────────────────────────────
  describe('getPerksForMinutes', () => {
    it('debe retornar vacío si no alcanza el tiempo de ninguna cortesía', () => {
      expect(pricingService.getPerksForMinutes(60, validScheme.perks)).toEqual([]);
    });

    it('debe retornar la primera cortesía al alcanzar los 156 minutos', () => {
      const perks = pricingService.getPerksForMinutes(156, validScheme.perks);
      expect(perks.length).toBe(1);
      expect(perks[0]).toContain('1 snack o bebida');
    });

    it('debe retornar ambas cortesías acumuladas al superar los 306 minutos', () => {
      const perks = pricingService.getPerksForMinutes(320, validScheme.perks);
      expect(perks.length).toBe(2);
      expect(perks[0]).toContain('1 snack o bebida');
      expect(perks[1]).toContain('2do snack o bebida');
    });
  });

  // ─── 4. DESGLOSE UNIFICADO DE ESTADÍA ────────────────────────────────────
  describe('calculateStayPricing', () => {
    it('debe calcular el desglose correctamente para un grupo de varias personas', () => {
      const breakdown = pricingService.calculateStayPricing(70, 3, validScheme, 1);
      expect(breakdown.costPerPerson).toBe(7);
      expect(breakdown.totalCost).toBe(21);
      expect(breakdown.complimentaryDrinksCount).toBe(3);
      expect(breakdown.pricingSchemeId).toBe('scheme-2026');
      expect(breakdown.pricingSchemeName).toBe('Tarifario Oficial 2026');
    });
  });

  // ─── 5. RECUPERACIÓN DEL TARIFARIO ACTIVO ────────────────────────────────
  describe('getActivePricingScheme', () => {
    it('debe lanzar NotFoundException si no hay ningún tarifario activo', async () => {
      mockPrisma.pricingScheme.findFirst.mockResolvedValue(null);
      await expect(pricingService.getActivePricingScheme()).rejects.toThrow(
        NotFoundException,
      );
    });

    it('debe retornar el esquema formateado si existe uno activo', async () => {
      mockPrisma.pricingScheme.findFirst.mockResolvedValue({
        id: 'scheme-1',
        name: 'Tarifario Oficial',
        description: null,
        isActive: true,
        startDate: new Date(),
        endDate: null,
        allDayRate: 30,
        drinksPerPerson: 1,
        tiers: validTiers,
        perks: [],
      });

      const result = await pricingService.getActivePricingScheme();
      expect(result.id).toBe('scheme-1');
      expect(result.tiers.length).toBe(validTiers.length);
    });
  });
});
