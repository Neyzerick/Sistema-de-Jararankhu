import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SettingsService } from './settings.service.js';
import { PricingService } from './pricing.service.js';

describe('SettingsService - Tarifarios y Preservación Histórica', () => {
  let settingsService: SettingsService;
  let pricingService: PricingService;
  let mockPrisma: any;
  let mockAudit: any;

  beforeEach(() => {
    mockPrisma = {
      $executeRaw: vi.fn(),
      pricingScheme: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
      },
      $transaction: vi.fn().mockImplementation((fn) => {
        if (typeof fn === 'function') return fn(mockPrisma);
        return Promise.all(fn);
      }),
    };

    mockAudit = {
      log: vi.fn().mockResolvedValue(undefined),
    };

    pricingService = new PricingService(mockPrisma);
    settingsService = new SettingsService(mockPrisma, mockAudit, pricingService);
  });

  describe('createPricingScheme', () => {
    it('guarda una versión inactiva sin cerrar la vigente', async () => {
      const dto = { name: 'Reserva', isActive: false, tiers: [{ fromMinutes: 0, toMinutes: 480, price: 9 }] };
      mockPrisma.pricingScheme.create.mockResolvedValue({ ...dto, allDayRate: 30, upsizePrice: 4 });

      const version = await settingsService.createPricingScheme(dto, 'admin-id');

      expect(version.isActive).toBe(false);
      expect(mockPrisma.pricingScheme.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.pricingScheme.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ isActive: false }),
      }));
    });
    it('debe bloquear la creación si los tramos no cumplen las reglas de validación', async () => {
      const invalidDto: any = {
        name: 'Tarifario Inválido',
        allDayRate: 30,
        tiers: [
          { fromMinutes: 10, toMinutes: 60, price: 5 }, // No empieza en 0
        ],
      };

      await expect(
        settingsService.createPricingScheme(invalidDto, 'admin-id'),
      ).rejects.toThrow(BadRequestException);
    });

    it('debe crear exitosamente un tarifario con tramos válidos y cerrar la vigencia del anterior si se activa', async () => {
      const validDto: any = {
        name: 'Tarifario Noviembre 2026',
        allDayRate: 30,
        drinksPerPerson: 1,
        isActive: true,
        tiers: [
          { fromMinutes: 0, toMinutes: 60, price: 6 },
          { fromMinutes: 60, toMinutes: 480, price: 30 },
        ],
        perks: [{ afterMinutes: 180, description: 'Snack' }],
      };

      mockPrisma.pricingScheme.create.mockResolvedValue({
        id: 'new-scheme-id',
        name: validDto.name,
        allDayRate: 30,
        isActive: true,
        tiers: validDto.tiers,
        perks: validDto.perks,
      });

      const result = await settingsService.createPricingScheme(validDto, 'admin-id');

      expect(mockPrisma.pricingScheme.updateMany).toHaveBeenCalledWith({
        where: { isActive: true },
        data: { isActive: false, endDate: expect.any(Date) },
      });
      expect(result.id).toBe('new-scheme-id');
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREAR_VERSION_TARIFARIO' }),
        mockPrisma,
      );
    });
  });

  describe('activatePricingScheme', () => {
    it('conserva la fecha de inicio cuando se reintenta activar la misma versión', async () => {
      const startDate = new Date('2026-01-10T12:00:00Z');
      mockPrisma.pricingScheme.findUnique.mockResolvedValue({
        id: 'vigente', isActive: true, startDate, allDayRate: 30, upsizePrice: 4,
        tiers: [{ fromMinutes: 0, toMinutes: 480, price: 30 }],
      });

      const version = await settingsService.activatePricingScheme('vigente', 'admin-id');
      expect(version.startDate).toEqual(startDate);
      expect(mockPrisma.pricingScheme.updateMany).not.toHaveBeenCalled();
      expect(mockAudit.log).not.toHaveBeenCalled();
    });
    it('debe rechazar la activación si el tarifario no existe', async () => {
      mockPrisma.pricingScheme.findUnique.mockResolvedValue(null);
      await expect(
        settingsService.activatePricingScheme('non-existent', 'admin-id'),
      ).rejects.toThrow(NotFoundException);
    });

    it('debe activar la versión y cerrar la vigencia del anterior', async () => {
      const existingScheme = {
        id: 'scheme-2',
        name: 'Tarifario 2',
        allDayRate: 30,
        tiers: [
          { fromMinutes: 0, toMinutes: 60, price: 6, orderIndex: 1 },
          { fromMinutes: 60, toMinutes: 480, price: 30, orderIndex: 2 },
        ],
        perks: [],
      };

      mockPrisma.pricingScheme.findUnique.mockResolvedValue(existingScheme);
      mockPrisma.pricingScheme.update.mockResolvedValue({
        ...existingScheme,
        isActive: true,
        startDate: new Date(),
        endDate: null,
      });

      const result = await settingsService.activatePricingScheme('scheme-2', 'admin-id');

      expect(mockPrisma.pricingScheme.updateMany).toHaveBeenCalledWith({
        where: { isActive: true },
        data: { isActive: false, endDate: expect.any(Date) },
      });
      expect(result.isActive).toBe(true);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'ACTIVAR_VERSION_TARIFARIO' }),
        mockPrisma,
      );
    });
  });

  describe('deletePricingScheme - Integridad de Auditoría', () => {
    it('no debe permitir eliminar un tarifario que está actualmente activo', async () => {
      mockPrisma.pricingScheme.findUnique.mockResolvedValue({
        id: 'active-scheme',
        name: 'Tarifario Activo',
        isActive: true,
        _count: { payments: 0 },
      });

      await expect(
        settingsService.deletePricingScheme('active-scheme', 'admin-id'),
      ).rejects.toThrow(/No se puede eliminar un tarifario que está actualmente activo/);
    });

    it('no debe permitir eliminar un tarifario que ya tiene pagos registrados (historial financiero)', async () => {
      mockPrisma.pricingScheme.findUnique.mockResolvedValue({
        id: 'used-scheme',
        name: 'Tarifario Usado',
        isActive: false,
        _count: { payments: 14 },
      });

      await expect(
        settingsService.deletePricingScheme('used-scheme', 'admin-id'),
      ).rejects.toThrow(/ya fue utilizado en 14 cobros de caja/);
    });

    it('debe permitir eliminar un tarifario inactivo que nunca tuvo cobros', async () => {
      mockPrisma.pricingScheme.findUnique.mockResolvedValue({
        id: 'unused-scheme',
        name: 'Borrador',
        isActive: false,
        _count: { payments: 0 },
      });

      const result = await settingsService.deletePricingScheme('unused-scheme', 'admin-id');
      expect(result.id).toBe('unused-scheme');
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'ELIMINAR_VERSION_TARIFARIO' }),
        mockPrisma,
      );
    });
  });
});
