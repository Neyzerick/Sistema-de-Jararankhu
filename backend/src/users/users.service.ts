import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { AssignRolesDto } from './dto/assign-roles.dto.js';

const VALID_ROLES = ['ADMINISTRADOR', 'CAJERO', 'MESERO', 'COCINERO'] as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(createUserDto: CreateUserDto, currentUserId?: string) {
    const existing = await this.prisma.user.findUnique({
      where: { username: createUserDto.username },
    });

    if (existing) {
      throw new ConflictException('El nombre de usuario ya está en uso');
    }

    // Validate roles
    for (const roleName of createUserDto.roles) {
      if (!VALID_ROLES.includes(roleName as any)) {
        throw new BadRequestException(`Rol no válido: ${roleName}`);
      }
    }

    const rolesInDb = await this.prisma.role.findMany({
      where: {
        name: { in: createUserDto.roles as any },
      },
    });

    if (rolesInDb.length !== createUserDto.roles.length) {
      throw new BadRequestException('Uno o más roles seleccionados no existen en la base de datos');
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        username: createUserDto.username,
        password: hashedPassword,
        firstName: createUserDto.firstName,
        lastName: createUserDto.lastName,
        userRoles: {
          create: rolesInDb.map((role) => ({
            roleId: role.id,
          })),
        },
      },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    await this.auditService.log({
      action: 'USER_CREATED',
      entity: 'User',
      entityId: user.id,
      userId: currentUserId,
      details: {
        username: user.username,
        roles: createUserDto.roles,
      },
    });

    return this.mapUser(user);
  }

  async findAll() {
    const users = await this.prisma.user.findMany({
      include: {
        userRoles: {
          include: { role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((u) => this.mapUser(u));
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return this.mapUser(user);
  }

  async update(id: string, updateUserDto: UpdateUserDto, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (updateUserDto.username && updateUserDto.username !== user.username) {
      const existing = await this.prisma.user.findUnique({
        where: { username: updateUserDto.username },
      });
      if (existing) {
        throw new ConflictException('El nombre de usuario ya está en uso');
      }
    }

    const dataToUpdate: any = {};
    if (updateUserDto.username) dataToUpdate.username = updateUserDto.username;
    if (updateUserDto.firstName) dataToUpdate.firstName = updateUserDto.firstName;
    if (updateUserDto.lastName) dataToUpdate.lastName = updateUserDto.lastName;
    if (updateUserDto.password) {
      dataToUpdate.password = await bcrypt.hash(updateUserDto.password, 10);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: dataToUpdate,
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    await this.auditService.log({
      action: 'USER_UPDATED',
      entity: 'User',
      entityId: updated.id,
      userId: currentUserId,
      details: {
        updatedFields: Object.keys(dataToUpdate).filter((k) => k !== 'password'),
      },
    });

    return this.mapUser(updated);
  }

  async toggleActive(id: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    // Don't allow an admin to deactivate themselves
    if (id === currentUserId) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive: !user.isActive },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    await this.auditService.log({
      action: updated.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entity: 'User',
      entityId: updated.id,
      userId: currentUserId,
      details: { isActive: updated.isActive },
    });

    return this.mapUser(updated);
  }

  async assignRoles(id: string, assignRolesDto: AssignRolesDto, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    for (const roleName of assignRolesDto.roles) {
      if (!VALID_ROLES.includes(roleName as any)) {
        throw new BadRequestException(`Rol no válido: ${roleName}`);
      }
    }

    const rolesInDb = await this.prisma.role.findMany({
      where: {
        name: { in: assignRolesDto.roles as any },
      },
    });

    if (rolesInDb.length !== assignRolesDto.roles.length) {
      throw new BadRequestException('Uno o más roles seleccionados no existen en la base de datos');
    }

    // Atomic update of user roles using transaction
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({
        where: { userId: id },
      });

      if (rolesInDb.length > 0) {
        await tx.userRole.createMany({
          data: rolesInDb.map((role) => ({
            userId: id,
            roleId: role.id,
          })),
        });
      }

      return tx.user.findUnique({
        where: { id },
        include: {
          userRoles: {
            include: { role: true },
          },
        },
      });
    });

    await this.auditService.log({
      action: 'USER_ROLES_ASSIGNED',
      entity: 'User',
      entityId: id,
      userId: currentUserId,
      details: { roles: assignRolesDto.roles },
    });

    return this.mapUser(updated);
  }

  async findAllRoles() {
    return this.prisma.role.findMany({
      orderBy: { name: 'asc' },
    });
  }

  private mapUser(user: any) {
    return {
      id: user.id,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      roles: user.userRoles?.map((ur: any) => ur.role.name) ?? [],
    };
  }
}
