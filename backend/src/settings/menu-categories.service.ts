import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ArchiveMenuCategoryDto } from './dto/category.dto.js';

const categorySummary = {
  id: true,
  name: true,
  isArchived: true,
  wasAssigned: true,
} satisfies Prisma.MenuCategorySelect;

function presentCategory({ wasAssigned, ...category }: Prisma.MenuCategoryGetPayload<{ select: typeof categorySummary }>) {
  return { ...category, canDelete: !wasAssigned };
}

async function lockCategory(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "categorias_menu" WHERE id = ${id} FOR UPDATE`;
  const category = await tx.menuCategory.findUnique({ where: { id }, select: categorySummary });
  if (!category) throw new NotFoundException('Categoría no encontrada');
  return category;
}

@Injectable()
export class MenuCategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const categories = await this.prisma.menuCategory.findMany({
      select: categorySummary,
      orderBy: { normalizedName: 'asc' },
    });
    return categories.map(presentCategory);
  }

  async save(name: string, userId: string, id?: string) {
    const data = { name, normalizedName: name.toLocaleLowerCase('es').normalize('NFC') };
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (id === undefined) {
          const category = await tx.menuCategory.create({ data, select: categorySummary });
          await this.audit.log({
            action: 'CREAR_CATEGORIA_MENU', entity: 'categorias_menu', entityId: category.id, userId,
            details: { name },
          }, tx);
          return presentCategory(category);
        }

        const previous = await lockCategory(tx, id);
        if (previous.isArchived) throw new BadRequestException('Restaura la categoría antes de editarla');
        if (previous.name === name) return presentCategory(previous);

        const category = await tx.menuCategory.update({ where: { id }, data, select: categorySummary });
        await this.audit.log({
          action: 'RENOMBRAR_CATEGORIA_MENU', entity: 'categorias_menu', entityId: id, userId,
          details: { name: { from: previous.name, to: name } },
        }, tx);
        return presentCategory(category);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ya existe una categoría con ese nombre');
      }
      throw error;
    }
  }

  async archive(id: string, { expectedProductCount, destinationId }: ArchiveMenuCategoryDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      // El conteo y el traslado se confirman con la misma lista de productos.
      await tx.$executeRaw`LOCK TABLE "items_menu" IN SHARE ROW EXCLUSIVE MODE`;
      const category = await lockCategory(tx, id);
      if (category.isArchived) throw new ConflictException('La categoría ya está archivada');

      const products = await tx.menuItem.findMany({
        where: { category: id }, select: { id: true }, orderBy: { id: 'asc' },
      });
      if (products.length !== expectedProductCount) {
        throw new ConflictException('El conteo de productos cambió. Recarga el catálogo y vuelve a confirmar');
      }

      const movedProductIds = products.map((product) => product.id);
      let destination = null;
      if (movedProductIds.length > 0) {
        if (!destinationId || destinationId === id) {
          throw new BadRequestException('Selecciona otra categoría activa para mover los productos');
        }
        const target = await tx.menuCategory.findUnique({ where: { id: destinationId }, select: categorySummary });
        if (!target || target.isArchived) {
          throw new BadRequestException('Selecciona otra categoría activa para mover los productos');
        }
        await tx.menuItem.updateMany({ where: { category: id }, data: { category: target.id } });
        destination = presentCategory({ ...target, wasAssigned: true });
      }

      const archived = await tx.menuCategory.update({
        where: { id }, data: { isArchived: true }, select: categorySummary,
      });
      await this.audit.log({
        action: 'ARCHIVAR_CATEGORIA_MENU', entity: 'categorias_menu', entityId: id, userId,
        details: { name: category.name, destinationId: destination?.id ?? null, movedProductIds },
      }, tx);
      return { category: presentCategory(archived), destination, movedProductIds };
    });
  }

  async restore(id: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const category = await lockCategory(tx, id);
      if (!category.isArchived) return presentCategory(category);
      const restored = await tx.menuCategory.update({
        where: { id }, data: { isArchived: false }, select: categorySummary,
      });
      await this.audit.log({
        action: 'RESTAURAR_CATEGORIA_MENU', entity: 'categorias_menu', entityId: id, userId,
        details: { name: category.name },
      }, tx);
      return presentCategory(restored);
    });
  }

  async remove(id: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE "items_menu" IN SHARE ROW EXCLUSIVE MODE`;
      const category = await lockCategory(tx, id);
      if (category.wasAssigned) {
        throw new ConflictException('Esta categoría tiene historial de productos y solo se puede archivar');
      }
      await tx.menuCategory.delete({ where: { id } });
      await this.audit.log({
        action: 'ELIMINAR_CATEGORIA_MENU', entity: 'categorias_menu', entityId: id, userId,
        details: { name: category.name },
      }, tx);
      return { id };
    });
  }
}
