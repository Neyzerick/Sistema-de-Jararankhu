import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PricingService } from './pricing.service.js';
import { CreateMenuItemDto, UpdateMenuItemDto } from './dto/catalog.dto.js';
import { CreatePricingSchemeDto } from './dto/pricing.dto.js';
import { MenuCategory, MenuSubcategory, Prisma } from '@prisma/client';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly pricingService: PricingService,
  ) {}

  // ─── CATÁLOGO DE MENÚ (PRODUCTOS / CORTESÍAS / ADICIONALES) ───────────────

  async getCatalog(filters?: {
    search?: string;
    category?: MenuCategory;
    type?: 'all' | 'complimentary' | 'additional';
    includeArchived?: boolean;
  }) {
    const whereClause: Prisma.MenuItemWhereInput = {};

    if (!filters?.includeArchived) {
      whereClause.isArchived = false;
    }

    if (filters?.category) {
      whereClause.category = filters.category;
    }

    if (filters?.type === 'complimentary') {
      whereClause.isComplimentary = true;
    } else if (filters?.type === 'additional') {
      whereClause.isComplimentary = false;
    }

    if (filters?.search && filters.search.trim()) {
      const term = filters.search.trim();
      whereClause.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.menuItem.findMany({
      where: whereClause,
      include: {
        _count: {
          select: { orderItems: true },
        },
      },
      orderBy: [
        { isArchived: 'asc' },
        { isAvailable: 'desc' },
        { displayOrder: 'asc' },
        { name: 'asc' },
      ],
    });

    return items.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      subcategory: item.subcategory,
      price: item.price ? Number(item.price) : 0,
      imageUrl: item.imageUrl,
      isComplimentary: item.isComplimentary,
      isAvailable: item.isAvailable,
      isArchived: item.isArchived,
      displayOrder: item.displayOrder,
      usedCount: item._count.orderItems,
      canDelete: item._count.orderItems === 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }));
  }

  async getCatalogCategories() {
    return {
      categories: Object.values(MenuCategory),
      subcategories: Object.values(MenuSubcategory),
    };
  }

  async createMenuItem(dto: CreateMenuItemDto, userId: string) {
    const price = dto.isComplimentary ? null : dto.price ?? null;

    const created = await this.prisma.menuItem.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        category: dto.category,
        subcategory: dto.subcategory || null,
        price,
        imageUrl: dto.imageUrl?.trim() || null,
        isComplimentary: dto.isComplimentary ?? true,
        isAvailable: dto.isAvailable ?? true,
        displayOrder: dto.displayOrder ?? 0,
      },
    });

    await this.auditService.log({
      action: 'CREAR_PRODUCTO_CATALOGO',
      entity: 'items_menu',
      entityId: String(created.id),
      userId,
      details: {
        name: created.name,
        category: created.category,
        isComplimentary: created.isComplimentary,
        price: created.price,
      },
    });

    return created;
  }

  async updateMenuItem(id: number, dto: UpdateMenuItemDto, userId: string) {
    const item = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Producto no encontrado');

    const updateData: Prisma.MenuItemUpdateInput = {};
    if (dto.name !== undefined) updateData.name = dto.name.trim();
    if (dto.description !== undefined) updateData.description = dto.description?.trim() || null;
    if (dto.category !== undefined) updateData.category = dto.category;
    if (dto.subcategory !== undefined) updateData.subcategory = dto.subcategory || null;
    if (dto.imageUrl !== undefined) updateData.imageUrl = dto.imageUrl?.trim() || null;
    if (dto.isComplimentary !== undefined) updateData.isComplimentary = dto.isComplimentary;
    if (dto.isAvailable !== undefined) updateData.isAvailable = dto.isAvailable;
    if (dto.isArchived !== undefined) updateData.isArchived = dto.isArchived;
    if (dto.displayOrder !== undefined) updateData.displayOrder = dto.displayOrder;

    if (dto.price !== undefined) {
      updateData.price = dto.price;
    }

    const updated = await this.prisma.menuItem.update({
      where: { id },
      data: updateData,
    });

    await this.auditService.log({
      action: 'ACTUALIZAR_PRODUCTO_CATALOGO',
      entity: 'items_menu',
      entityId: String(id),
      userId,
      details: { changes: { ...dto } },
    });

    return updated;
  }

  async toggleActiveMenuItem(id: number, userId: string) {
    const item = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Producto no encontrado');

    const updated = await this.prisma.menuItem.update({
      where: { id },
      data: { isAvailable: !item.isAvailable },
    });

    await this.auditService.log({
      action: updated.isAvailable ? 'ACTIVAR_PRODUCTO_CATALOGO' : 'DESACTIVAR_PRODUCTO_CATALOGO',
      entity: 'items_menu',
      entityId: String(id),
      userId,
      details: { name: updated.name, isAvailable: updated.isAvailable },
    });

    return updated;
  }

  async archiveMenuItem(id: number, userId: string) {
    const item = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Producto no encontrado');

    const updated = await this.prisma.menuItem.update({
      where: { id },
      data: { isArchived: true, isAvailable: false },
    });

    await this.auditService.log({
      action: 'ARCHIVAR_PRODUCTO_CATALOGO',
      entity: 'items_menu',
      entityId: String(id),
      userId,
      details: { name: updated.name },
    });

    return updated;
  }

  async unarchiveMenuItem(id: number, userId: string) {
    const item = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Producto no encontrado');

    const updated = await this.prisma.menuItem.update({
      where: { id },
      data: { isArchived: false, isAvailable: true },
    });

    await this.auditService.log({
      action: 'DESARCHIVAR_PRODUCTO_CATALOGO',
      entity: 'items_menu',
      entityId: String(id),
      userId,
      details: { name: updated.name },
    });

    return updated;
  }

  async deleteMenuItem(id: number, userId: string) {
    const item = await this.prisma.menuItem.findUnique({
      where: { id },
      include: {
        _count: {
          select: { orderItems: true },
        },
      },
    });

    if (!item) throw new NotFoundException('Producto no encontrado');

    if (item._count.orderItems > 0) {
      throw new BadRequestException(
        'El producto ya tiene pedidos registrados en el sistema. Para preservar la integridad histórica de caja y pedidos, no puede eliminarse; debe archivarse o desactivarse.',
      );
    }

    await this.prisma.menuItem.delete({ where: { id } });

    await this.auditService.log({
      action: 'ELIMINAR_PRODUCTO_CATALOGO',
      entity: 'items_menu',
      entityId: String(id),
      userId,
      details: { name: item.name },
    });

    return { message: 'Producto eliminado exitosamente', id };
  }

  // ─── TARIFARIOS Y REGLAS DE CORTESÍAS ─────────────────────────────────────

  async getPricingSchemes() {
    const schemes = await this.prisma.pricingScheme.findMany({
      include: {
        createdBy: {
          select: { id: true, username: true, firstName: true, lastName: true },
        },
        tiers: {
          orderBy: { orderIndex: 'asc' },
        },
        perks: {
          orderBy: { afterMinutes: 'asc' },
        },
        _count: {
          select: { payments: true },
        },
      },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    });

    return schemes.map((s) => ({
      ...s,
      allDayRate: Number(s.allDayRate),
      upsizePrice: Number(s.upsizePrice),
      tiers: s.tiers.map((t) => ({
        ...t,
        price: Number(t.price),
      })),
      paymentsCount: s._count.payments,
    }));
  }

  async getActivePricingScheme() {
    return this.pricingService.getActivePricingScheme();
  }

  async createPricingScheme(dto: CreatePricingSchemeDto, userId: string) {
    // 1. Validar estrictamente los tramos del tarifario antes de guardar
    this.pricingService.validateTiers(dto.tiers, dto.allDayRate);

    const shouldActivate = dto.isActive ?? true;

    // Si se activa inmediatamente, cerrar la vigencia del anterior
    if (shouldActivate) {
      await this.prisma.pricingScheme.updateMany({
        where: { isActive: true },
        data: { isActive: false, endDate: new Date() },
      });
    }

    const created = await this.prisma.pricingScheme.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        isActive: shouldActivate,
        startDate: new Date(),
        allDayRate: dto.allDayRate ?? 30.0,
        drinksPerPerson: dto.drinksPerPerson ?? 1,
        upsizePrice: dto.upsizePrice ?? 4,
        createdById: userId,
        tiers: {
          create: dto.tiers.map((t, index) => ({
            fromMinutes: t.fromMinutes,
            toMinutes: t.toMinutes,
            price: t.price,
            orderIndex: t.orderIndex ?? index + 1,
          })),
        },
        perks: dto.perks
          ? {
              create: dto.perks.map((p) => ({
                afterMinutes: p.afterMinutes,
                description: p.description.trim(),
              })),
            }
          : undefined,
      },
      include: {
        tiers: { orderBy: { orderIndex: 'asc' } },
        perks: { orderBy: { afterMinutes: 'asc' } },
      },
    });

    await this.auditService.log({
      action: 'CREAR_VERSION_TARIFARIO',
      entity: 'tarifarios',
      entityId: created.id,
      userId,
      details: {
        name: created.name,
        isActive: created.isActive,
        allDayRate: created.allDayRate,
      upsizePrice: created.upsizePrice,
        tiersCount: created.tiers.length,
      },
    });

    return {
      ...created,
      allDayRate: Number(created.allDayRate),
      upsizePrice: Number(created.upsizePrice),
      tiers: created.tiers.map((t) => ({
        ...t,
        price: Number(t.price),
      })),
    };
  }

  async activatePricingScheme(id: string, userId: string) {
    const target = await this.prisma.pricingScheme.findUnique({
      where: { id },
      include: {
        tiers: { orderBy: { orderIndex: 'asc' } },
        perks: { orderBy: { afterMinutes: 'asc' } },
      },
    });

    if (!target) throw new NotFoundException('Tarifario no encontrado');

    // Validar estrictamente los tramos del tarifario antes de permitir su activación
    this.pricingService.validateTiers(
      target.tiers.map((t) => ({
        fromMinutes: t.fromMinutes,
        toMinutes: t.toMinutes,
        price: Number(t.price),
        orderIndex: t.orderIndex,
      })),
      Number(target.allDayRate),
    );

    const now = new Date();

    // Desactivar cualquier otro tarifario activo
    await this.prisma.pricingScheme.updateMany({
      where: { isActive: true },
      data: { isActive: false, endDate: now },
    });

    const updated = await this.prisma.pricingScheme.update({
      where: { id },
      data: { isActive: true, startDate: now, endDate: null },
      include: {
        tiers: { orderBy: { orderIndex: 'asc' } },
        perks: { orderBy: { afterMinutes: 'asc' } },
      },
    });

    await this.auditService.log({
      action: 'ACTIVAR_VERSION_TARIFARIO',
      entity: 'tarifarios',
      entityId: id,
      userId,
      details: { name: updated.name },
    });

    return {
      ...updated,
      allDayRate: Number(updated.allDayRate),
      upsizePrice: Number(updated.upsizePrice),
      tiers: updated.tiers.map((t) => ({
        ...t,
        price: Number(t.price),
      })),
    };
  }

  async deletePricingScheme(id: string, userId: string) {
    const target = await this.prisma.pricingScheme.findUnique({
      where: { id },
      include: {
        _count: {
          select: { payments: true },
        },
      },
    });

    if (!target) throw new NotFoundException('Tarifario no encontrado');

    if (target.isActive) {
      throw new BadRequestException(
        'No se puede eliminar un tarifario que está actualmente activo. Debe activar otra versión primero.',
      );
    }

    if (target._count.payments > 0) {
      throw new BadRequestException(
        `Este tarifario ya fue utilizado en ${target._count.payments} cobros de caja. Para garantizar la integridad histórica y de auditoría financiera, no puede eliminarse.`,
      );
    }

    // Eliminar tramos y cortesías asociados y luego el tarifario
    await this.prisma.$transaction([
      this.prisma.pricingTier.deleteMany({ where: { pricingSchemeId: id } }),
      this.prisma.pricingPerk.deleteMany({ where: { pricingSchemeId: id } }),
      this.prisma.pricingScheme.delete({ where: { id } }),
    ]);

    await this.auditService.log({
      action: 'ELIMINAR_VERSION_TARIFARIO',
      entity: 'tarifarios',
      entityId: id,
      userId,
      details: { name: target.name },
    });

    return { message: 'Tarifario eliminado exitosamente', id };
  }
}
