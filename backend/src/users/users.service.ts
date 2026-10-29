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
import { generateTemporaryPassword } from '../auth/utils/temporary-password.js';
import { AUTH_CONSTANTS } from '../auth/auth.constants.js';

const VALID_ROLES = ['ADMINISTRADOR', 'CAJERO', 'MESERO', 'COCINERO'] as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(createUserDto: CreateUserDto, currentUserId?: string) {
    const username = createUserDto.username.trim().toLowerCase();
    const firstName = createUserDto.firstName.trim();
    const lastName = createUserDto.lastName.trim();
    const email = createUserDto.email?.trim().toLowerCase() || null;

    // Validar que el username no tenga espacios
    if (/\s/.test(username)) {
      throw new BadRequestException('El nombre de usuario no puede contener espacios');
    }

    const existingUsername = await this.prisma.user.findUnique({ where: { username } });
    if (existingUsername) {
      throw new ConflictException('El nombre de usuario ya está en uso');
    }

    if (email) {
      const existingEmail = await this.prisma.user.findUnique({ where: { email } });
      if (existingEmail) {
        throw new ConflictException('El correo electrónico ya está registrado');
      }
    }

    // Validar roles
    for (const roleName of createUserDto.roles) {
      if (!VALID_ROLES.includes(roleName as any)) {
        throw new BadRequestException(`Rol no válido: ${roleName}`);
      }
    }

    const rolesInDb = await this.prisma.role.findMany({
      where: { name: { in: createUserDto.roles as any } },
    });

    if (rolesInDb.length !== createUserDto.roles.length) {
      throw new BadRequestException('Uno o más roles seleccionados no existen en la base de datos');
    }

    // Generar contraseña temporal aleatoria
    const tempPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(tempPassword, AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        username,
        firstName,
        lastName,
        email,
        accessStatus: 'ACTIVE',
        mustChangePassword: true,
        passwordHash,
        userRoles: {
          create: rolesInDb.map((role) => ({ roleId: role.id })),
        },
      },
      include: {
        userRoles: { include: { role: true } },
      },
    });

    await this.auditService.log({
      action: 'USER_CREATED',
      entity: 'User',
      entityId: user.id,
      userId: currentUserId,
      details: {
        username: user.username,
        firstName,
        lastName,
        roles: createUserDto.roles,
        mustChangePassword: true,
      },
    });

    // Retornar la contraseña temporal para que el admin se la dé al empleado
    return {
      ...this.mapUser(user),
      temporaryPassword: tempPassword,
    };
  }

  async findAll() {
    const users = await this.prisma.user.findMany({
      include: {
        userRoles: { include: { role: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((u) => this.mapUser(u));
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { userRoles: { include: { role: true } } },
    });

    if (!user) throw new NotFoundException('Usuario no encontrado');

    return this.mapUser(user);
  }

  async update(id: string, updateUserDto: UpdateUserDto, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuario no encontrado');

    const dataToUpdate: any = {};

    if (updateUserDto.firstName) {
      dataToUpdate.firstName = updateUserDto.firstName.trim();
    }

    if (updateUserDto.lastName) {
      dataToUpdate.lastName = updateUserDto.lastName.trim();
    }

    if (updateUserDto.username) {
      const newUsername = updateUserDto.username.trim().toLowerCase();
      if (/\s/.test(newUsername)) {
        throw new BadRequestException('El nombre de usuario no puede contener espacios');
      }
      if (newUsername !== user.username) {
        const existing = await this.prisma.user.findUnique({ where: { username: newUsername } });
        if (existing) throw new ConflictException('El nombre de usuario ya está en uso');
        dataToUpdate.username = newUsername;
      }
    }

    if (updateUserDto.email) {
      const newEmail = updateUserDto.email.toLowerCase().trim();
      if (newEmail !== user.email) {
        const existing = await this.prisma.user.findUnique({ where: { email: newEmail } });
        if (existing) throw new ConflictException('El correo electrónico ya está registrado');
        dataToUpdate.email = newEmail;
      }
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: dataToUpdate,
      include: { userRoles: { include: { role: true } } },
    });

    await this.auditService.log({
      action: 'USER_UPDATED',
      entity: 'User',
      entityId: updated.id,
      userId: currentUserId,
      details: { updatedFields: Object.keys(dataToUpdate) },
    });

    return this.mapUser(updated);
  }

  async toggleActive(id: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { userRoles: { include: { role: true } } },
    });

    if (!user) throw new NotFoundException('Usuario no encontrado');

    if (id === currentUserId) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    }

    const isCurrentAdmin = user.userRoles.some((ur) => ur.role.name === 'ADMINISTRADOR');

    if (user.accessStatus === 'ACTIVE' && isCurrentAdmin) {
      const otherActiveAdminsCount = await this.prisma.user.count({
        where: {
          id: { not: id },
          accessStatus: 'ACTIVE',
          userRoles: { some: { role: { name: 'ADMINISTRADOR' } } },
        },
      });

      if (otherActiveAdminsCount === 0) {
        throw new BadRequestException(
          'No es posible desactivar este usuario porque es el único administrador activo del sistema',
        );
      }
    }

    const newStatus = user.accessStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const updated = await this.prisma.user.update({
      where: { id },
      data: { accessStatus: newStatus },
      include: { userRoles: { include: { role: true } } },
    });

    await this.auditService.log({
      action: newStatus === 'ACTIVE' ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entity: 'User',
      entityId: id,
      userId: currentUserId,
      details: { username: user.username, newStatus },
    });

    return this.mapUser(updated);
  }

  /** Restablecimiento de contraseña por el administrador: genera una nueva temporal */
  async resetAccessByAdmin(id: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });

    if (!user) throw new NotFoundException('Usuario no encontrado');

    if (id === currentUserId) {
      throw new BadRequestException('No puedes restablecer tu propia contraseña desde aquí. Usa "Cambiar contraseña".');
    }

    // Generar nueva contraseña temporal
    const tempPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(tempPassword, AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS);

    await this.prisma.user.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: true,
        accessStatus: 'ACTIVE',
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await this.auditService.log({
      action: 'PASSWORD_RESET_BY_ADMIN',
      entity: 'User',
      entityId: user.id,
      userId: currentUserId,
      details: { username: user.username },
    });

    return {
      message: `Contraseña restablecida. Entrega la contraseña temporal al empleado @${user.username}.`,
      username: user.username,
      temporaryPassword: tempPassword,
    };
  }

  /** Antiguo resend-activation — mantener por compatibilidad pero sin email */
  async resendActivation(id: string, currentUserId?: string) {
    return this.resetAccessByAdmin(id, currentUserId);
  }

  async assignRoles(id: string, assignRolesDto: AssignRolesDto, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { userRoles: { include: { role: true } } },
    });

    if (!user) throw new NotFoundException('Usuario no encontrado');

    for (const roleName of assignRolesDto.roles) {
      if (!VALID_ROLES.includes(roleName as any)) {
        throw new BadRequestException(`Rol no válido: ${roleName}`);
      }
    }

    const rolesInDb = await this.prisma.role.findMany({
      where: { name: { in: assignRolesDto.roles as any } },
    });

    if (rolesInDb.length !== assignRolesDto.roles.length) {
      throw new BadRequestException('Uno o más roles seleccionados no existen en la base de datos');
    }

    // Eliminar roles actuales y asignar nuevos
    await this.prisma.$transaction([
      this.prisma.userRole.deleteMany({ where: { userId: id } }),
      this.prisma.userRole.createMany({
        data: rolesInDb.map((role) => ({ userId: id, roleId: role.id })),
      }),
    ]);

    await this.auditService.log({
      action: 'ROLES_UPDATED',
      entity: 'User',
      entityId: id,
      userId: currentUserId,
      details: { roles: assignRolesDto.roles },
    });

    const updated = await this.prisma.user.findUnique({
      where: { id },
      include: { userRoles: { include: { role: true } } },
    });

    return this.mapUser(updated!);
  }

  async findAllRoles() {
    return this.prisma.role.findMany({ orderBy: { name: 'asc' } });
  }

  async remove(id: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        userRoles: { include: { role: true } },
        _count: {
          select: {
            stays: true,
            openedCashShifts: true,
            cashMovements: true,
            payments: true,
          },
        },
      },
    });

    if (!user) throw new NotFoundException('Usuario no encontrado');

    if (id === currentUserId) {
      throw new BadRequestException('No puedes eliminar tu propia cuenta');
    }

    const isAdmin = user.userRoles.some((ur) => ur.role.name === 'ADMINISTRADOR');

    if (isAdmin) {
      const otherActiveAdminsCount = await this.prisma.user.count({
        where: {
          id: { not: id },
          accessStatus: 'ACTIVE',
          userRoles: { some: { role: { name: 'ADMINISTRADOR' } } },
        },
      });

      if (otherActiveAdminsCount === 0) {
        throw new BadRequestException(
          'No es posible eliminar a este usuario porque es el único administrador activo del sistema',
        );
      }
    }

    const hasTransactions =
      user._count.stays > 0 ||
      user._count.openedCashShifts > 0 ||
      user._count.cashMovements > 0 ||
      user._count.payments > 0;

    if (hasTransactions) {
      throw new ConflictException(
        `No es posible eliminar físicamente al usuario @${user.username} porque tiene registros históricos vinculados. Puedes cambiar su estado a INACTIVO para revocar su acceso.`,
      );
    }

    await this.prisma.user.delete({ where: { id } });

    await this.auditService.log({
      action: 'USER_DELETED',
      entity: 'User',
      entityId: id,
      userId: currentUserId,
      details: { username: user.username, roles: user.userRoles.map((ur) => ur.role.name) },
    });

    return { message: `Usuario @${user.username} eliminado exitosamente del sistema` };
  }

  private mapUser(user: any) {
    return {
      id: user.id,
      username: user.username,
      email: user.email ?? null,
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      accessStatus: user.accessStatus,
      mustChangePassword: user.mustChangePassword ?? false,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      roles: user.userRoles?.map((ur: any) => ur.role.name) ?? [],
    };
  }
}
