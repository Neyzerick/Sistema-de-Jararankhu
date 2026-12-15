import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PricingService } from './pricing.service.js';
import { CreateMenuItemDto, MenuSection, ReorderCatalogDto, UpdateMenuItemDto } from './dto/catalog.dto.js';
import { CreatePricingSchemeDto } from './dto/pricing.dto.js';
import { MenuItem, Prisma } from '@prisma/client';
import { prepareProductPhoto, type CatalogImageFile } from './catalog-product-photo.js';

const pricingDetails = {
  tiers: { orderBy: { orderIndex: 'asc' } },
  perks: { orderBy: { afterMinutes: 'asc' } },
} satisfies Prisma.PricingSchemeInclude;

type PricingVersion = Prisma.PricingSchemeGetPayload<{ include: typeof pricingDetails }>;

function presentPricingVersion<T extends PricingVersion>({ allDayRate, upsizePrice, tiers, ...version }: T) {
  return {
    ...version,
    allDayRate: Number(allDayRate),
    upsizePrice: Number(upsizePrice),
    tiers: tiers.map((tier) => ({ ...tier, price: Number(tier.price) })),
  };
}

// Administración cierra la versión vigente en el mismo instante en que activa la siguiente.
function endActivePricing(tx: Prisma.TransactionClient, endDate: Date) {
  return tx.pricingScheme.updateMany({ where: { isActive: true }, data: { isActive: false, endDate } });
}

const catalogDetails = {
  menuCategory: { select: { name: true } },
  _count: { select: { orderItems: true } },
} satisfies Prisma.MenuItemInclude;

const menuSections = {
  [MenuSection.CORTESIA]: { flag: 'isComplimentary', order: 'complimentaryOrder' },
  [MenuSection.ADICIONAL]: { flag: 'isAdditional', order: 'additionalOrder' },
  [MenuSection.YAPA]: { flag: 'isYapa', order: 'yapaOrder' },
} as const;

function presentProduct({ _count, ...item }: Prisma.MenuItemGetPayload<{ include: typeof catalogDetails }>) {
  return {
    ...item,
    price: item.price === null ? null : Number(item.price),
    usedCount: _count.orderItems,
    canDelete: _count.orderItems === 0,
  };
}

async function validateCategory(tx: Prisma.TransactionClient, id: string) {
  const category = await tx.menuCategory.findUnique({ where: { id }, select: { isArchived: true } });
  if (!category) throw new BadRequestException('La categoría seleccionada no existe');
  if (category.isArchived) throw new BadRequestException('Selecciona una categoría activa');
}

function validateProduct(item: Pick<MenuItem, 'name' | 'isComplimentary' | 'isAdditional' | 'isYapa' | 'price'>) {
  if (!item.name) throw new BadRequestException('El nombre del producto es obligatorio');
  if (!item.isComplimentary && !item.isAdditional && !item.isYapa) {
    throw new BadRequestException('Selecciona al menos una sección del menú');
  }
  if (item.isAdditional && item.price === null) {
    throw new BadRequestException('Ingresa el precio del adicional');
  }
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly pricingService: PricingService,
  ) { }

  // ─── CATÁLOGO DE MENÚ (PRODUCTOS / CORTESÍAS / ADICIONALES) ───────────────

  async consultarCatalogo(filters?: {
    search?: string;
    category?: string;
    type?: 'all' | 'complimentary' | 'additional' | 'yapa';
    includeArchived?: boolean;
  }) {
    const where: Prisma.MenuItemWhereInput = {};
    if (!filters?.includeArchived) where.isArchived = false;
    if (filters?.category) where.category = filters.category;
    if (filters?.type === 'complimentary') where.isComplimentary = true;
    if (filters?.type === 'additional') where.isAdditional = true;
    if (filters?.type === 'yapa') where.isYapa = true;
    const term = filters?.search?.trim();
    if (term) {
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { menuCategory: { name: { contains: term, mode: 'insensitive' } } },
      ];
    }
    const items = await this.prisma.menuItem.findMany({
      where, include: catalogDetails,
      orderBy: [{ isArchived: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    });
    return items.map(presentProduct);
  }

  /**
   * Vista mínima y pública del catálogo. Esta consulta no debe reutilizar el
   * catálogo administrativo: no expone ids, destinos, secciones, métricas ni
   * información que permita operar el sistema.
   */
  async getPublicMenu() {
    const items = await this.prisma.menuItem.findMany({
      where: {
        isArchived: false,
        isAvailable: true,
        isAdditional: true,
        menuCategory: { isArchived: false },
      },
      select: {
        name: true,
        description: true,
        imageUrl: true,
        price: true,
        menuCategory: { select: { name: true } },
      },
      orderBy: [
        { additionalOrder: 'asc' },
        { id: 'asc' },
      ],
    });

    const categories = new Map<string, {
      name: string;
      products: { name: string; description: string | null; imageUrl: string | null; price: number | null }[];
    }>();

    for (const item of items) {
      const categoryName = item.menuCategory.name;
      const category = categories.get(categoryName) ?? { name: categoryName, products: [] };
      category.products.push({
        name: item.name,
        description: item.description,
        imageUrl: item.imageUrl,
        price: item.price === null ? null : Number(item.price),
      });
      categories.set(categoryName, category);
    }

    return { categories: [...categories.values()] };
  }

  async getProductPhoto(id: string) {
    const photo = await this.prisma.menuItemPhoto.findUnique({
      where: { id }, select: { content: true },
    });
    if (!photo) throw new NotFoundException('Imagen no encontrada');
    return photo.content;
  }

  async crearProducto(dto: CreateMenuItemDto, userId: string, file?: CatalogImageFile) {
    const photo = await prepareProductPhoto(file);
    const data = {
      ...dto,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
      imageUrl: dto.imageUrl?.trim() || null,
      price: dto.price == null ? null : new Prisma.Decimal(dto.price),
      isComplimentary: dto.isComplimentary ?? true,
      isAdditional: dto.isAdditional ?? false,
      isYapa: dto.isYapa ?? false,
    };
    validateProduct(data);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE "items_menu" IN ROW EXCLUSIVE MODE`;
      await validateCategory(tx, dto.category);
      const item = presentProduct(await tx.menuItem.create({
        data: {
          ...data,
          ...(photo && { imageUrl: photo.url, photo: { create: { id: photo.id, content: photo.content } } }),
        },
        include: catalogDetails,
      }));
      await this.auditService.log({
        action: 'CREAR_PRODUCTO_CATALOGO', entity: 'items_menu', entityId: String(item.id), userId,
        details: { ...data, price: item.price, imageUrl: item.imageUrl },
      }, tx);
      return item;
    });
  }

  async editarProducto(id: number, dto: UpdateMenuItemDto, userId: string, file?: CatalogImageFile) {
    const photo = await prepareProductPhoto(file);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE "items_menu" IN ROW EXCLUSIVE MODE`;
      await tx.$queryRaw`SELECT id FROM "items_menu" WHERE id = ${id} FOR UPDATE`;
      const current = await tx.menuItem.findUnique({ where: { id }, include: catalogDetails });
      if (!current) throw new NotFoundException('Producto no encontrado');
      if (current.isArchived) throw new BadRequestException('Desarchiva el producto antes de editarlo');

      const data = {
        ...dto,
        name: dto.name?.trim(),
        description: dto.description === undefined ? undefined : dto.description?.trim() || null,
        imageUrl: photo?.url ?? (dto.imageUrl === undefined ? undefined : dto.imageUrl?.trim() || null),
        price: dto.price === undefined ? undefined : dto.price === null ? null : new Prisma.Decimal(dto.price),
      };
      validateProduct({
        name: data.name ?? current.name,
        isComplimentary: data.isComplimentary ?? current.isComplimentary,
        isAdditional: data.isAdditional ?? current.isAdditional,
        isYapa: data.isYapa ?? current.isYapa,
        price: data.price === undefined ? current.price : data.price,
      });
      if (data.category !== undefined && data.category !== current.category) {
        await validateCategory(tx, data.category);
      }
      const previous = presentProduct(current);
      const item = presentProduct(await tx.menuItem.update({ where: { id }, data, include: catalogDetails }));
      if (data.imageUrl !== undefined && data.imageUrl !== current.imageUrl) {
        await tx.menuItemPhoto.deleteMany({ where: { menuItemId: id } });
        if (photo) {
          await tx.menuItemPhoto.create({ data: { id: photo.id, menuItemId: id, content: photo.content } });
        }
      }
      const changedFields = new Set(Object.keys(dto) as (keyof UpdateMenuItemDto)[]);
      if (photo) changedFields.add('imageUrl');
      const changes: Prisma.InputJsonObject = Object.fromEntries(
        [...changedFields]
          .filter((key) => previous[key] !== item[key])
          .map((key) => [key, { from: previous[key], to: item[key] }]),
      );
      if (Object.keys(changes).length > 0) {
        await this.auditService.log({
          action: 'ACTUALIZAR_PRODUCTO_CATALOGO', entity: 'items_menu', entityId: String(id), userId,
          details: { changes },
        }, tx);
      }
      return item;
    });
  }

  async reorderMenu({ section, ids, previousIds }: ReorderCatalogDto, userId: string) {
    const { flag, order } = menuSections[section];
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE "items_menu" IN SHARE ROW EXCLUSIVE MODE`;
      const items = await tx.menuItem.findMany({
        where: { isArchived: false, [flag]: true },
        select: { id: true },
        orderBy: [{ [order]: 'asc' }, { id: 'asc' }],
      });
      const currentIds = items.map(({ id }) => id);
      const newIds = new Set(ids);
      if (ids.length !== items.length || previousIds.length !== items.length ||
        currentIds.some((id, index) => id !== previousIds[index] || !newIds.has(id))) {
        throw new ConflictException('El menú cambió. Recarga el orden e inténtalo de nuevo');
      }
      if (ids.every((id, index) => id === currentIds[index])) return { ids };
      for (const [index, id] of ids.entries()) {
        await tx.menuItem.update({ where: { id }, data: { [order]: index + 1 } });
      }
      await this.auditService.log({
        action: 'REORDENAR_CATALOGO', entity: 'items_menu', entityId: section, userId,
        details: { section, previousIds: currentIds, ids },
      }, tx);
      return { ids };
    });
  }

  async archivarProducto(id: number, userId: string) {
    const producto = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!producto) throw new NotFoundException('Producto no encontrado');

    const productoActualizado = await this.prisma.menuItem.update({
      where: { id },
      data: { isArchived: true, isAvailable: false },
    });

    await this.auditService.log({
      action: 'ARCHIVAR_PRODUCTO_CATALOGO',
      entity: 'items_menu',
      entityId: String(id),
      userId,
      details: { name: productoActualizado.name },
    });

    return productoActualizado;
  }

  async desarchivarProducto(id: number, userId: string) {
    const producto = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!producto) throw new NotFoundException('Producto no encontrado');

    const productoActualizado = await this.prisma.menuItem.update({
      where: { id },
      data: { isArchived: false, isAvailable: true },
    });

    await this.auditService.log({
      action: 'DESARCHIVAR_PRODUCTO_CATALOGO',
      entity: 'items_menu',
      entityId: String(id),
      userId,
      details: { name: productoActualizado.name },
    });

    return productoActualizado;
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
        ...pricingDetails,
        _count: {
          select: { payments: true },
        },
      },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    });

    return schemes.map((s) => ({
      ...presentPricingVersion(s),
      paymentsCount: s._count.payments,
    }));
  }

  async getActivePricingScheme() {
    return this.pricingService.getActivePricingScheme();
  }

  // Dos administradores pueden activar versiones simultáneamente, incluso cuando
  // todavía no hay una vigente. El bloqueo ordena las escrituras y permite las
  // consultas de Caja. Un fallo revierte tanto la vigencia como su auditoría.
  private changePricing<T>(change: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE "tarifarios" IN SHARE ROW EXCLUSIVE MODE`;
      return change(tx);
    });
  }

  async createPricingScheme(dto: CreatePricingSchemeDto, userId: string) {
    // 1. Validar estrictamente los tramos del tarifario antes de guardar
    this.pricingService.validateTiers(dto.tiers);

    const shouldActivate = dto.isActive ?? true;

    return this.changePricing(async (tx) => {
      const now = new Date();
      if (shouldActivate) await endActivePricing(tx, now);

      const created = await tx.pricingScheme.create({
        data: {
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          isActive: shouldActivate,
          startDate: now,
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
        include: pricingDetails,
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
      }, tx);

      return presentPricingVersion(created);
    });
  }

  async activatePricingScheme(id: string, userId: string) {
    return this.changePricing(async (tx) => {
      const target = await tx.pricingScheme.findUnique({
        where: { id },
        include: pricingDetails,
      });

      if (!target) throw new NotFoundException('Tarifario no encontrado');

      const version = presentPricingVersion(target);
      this.pricingService.validateTiers(version.tiers);
      if (target.isActive) return version;

      const now = new Date();
      await endActivePricing(tx, now);
      const updated = await tx.pricingScheme.update({
        where: { id },
        data: { isActive: true, startDate: now, endDate: null },
        include: pricingDetails,
      });

      await this.auditService.log({
        action: 'ACTIVAR_VERSION_TARIFARIO',
        entity: 'tarifarios',
        entityId: id,
        userId,
        details: { name: updated.name },
      }, tx);

      return presentPricingVersion(updated);
    });
  }

  async deletePricingScheme(id: string, userId: string) {
    return this.changePricing(async (tx) => {
      const target = await tx.pricingScheme.findUnique({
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

      // Las relaciones en PostgreSQL eliminan los tramos y beneficios por cascada.
      await tx.pricingScheme.delete({ where: { id } });

      await this.auditService.log({
        action: 'ELIMINAR_VERSION_TARIFARIO',
        entity: 'tarifarios',
        entityId: id,
        userId,
        details: { name: target.name },
      }, tx);

      return { message: 'Tarifario eliminado exitosamente', id };
    });
  }
}
