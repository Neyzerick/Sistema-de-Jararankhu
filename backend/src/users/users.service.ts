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
import { generateTemporaryPassword } from '../auth/utils/temporary-password.js';
import { CONSTANTES_AUTENTICACION } from '../auth/auth.constants.js';
import { Prisma, RoleName } from '@prisma/client';

const VALID_ROLES = ['ADMINISTRADOR', 'CAJERO', 'MESERO', 'COCINERO'] as const;
const isRoleName = (value: string): value is RoleName =>
  VALID_ROLES.some((role) => role === value);
const parseRoleNames = (values: string[]): RoleName[] => values.map((value) => {
  if (!isRoleName(value)) {
    throw new BadRequestException(`Rol no válido: ${value}`);
  }
  return value;
});
type UserWithRoles = Prisma.UserGetPayload<{
  include: { userRoles: { include: { role: true } } };
}>;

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

    const rolesInDb = await this.findRoles(createUserDto.roles, this.prisma);

    // Generar contraseña temporal aleatoria
    const claveTemporal = generateTemporaryPassword();
    const hashDeClave = await bcrypt.hash(claveTemporal, CONSTANTES_AUTENTICACION.RONDAS_BCRYPT);

    const user = await this.prisma.user.create({
      data: {
        username,
        firstName,
        lastName,
        email,
        accessStatus: 'ACTIVE',
        mustChangePassword: true,
        passwordHash: hashDeClave,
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
      temporaryPassword: claveTemporal,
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
      const otherActiveAdminsCount = await this.countOtherActiveAdmins(id);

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
  async restablecerAccesoPorAdmin(id: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });

    if (!user) throw new NotFoundException('Usuario no encontrado');

    if (id === currentUserId) {
      throw new BadRequestException('No puedes restablecer tu propia contraseña desde aquí. Usa "Cambiar contraseña".');
    }

    // Generar nueva contraseña temporal
    const claveTemporal = generateTemporaryPassword();
    const hashDeClave = await bcrypt.hash(claveTemporal, CONSTANTES_AUTENTICACION.RONDAS_BCRYPT);

    await this.prisma.user.update({
      where: { id },
      data: {
        passwordHash: hashDeClave,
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
      temporaryPassword: claveTemporal,
    };
  }

  async update(id: string, datos: UpdateUserDto, currentUserId?: string) {
    const { firstName, lastName, username, roles } = datos;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const include = { userRoles: { include: { role: true } } } as const;
        const user = await tx.user.findUnique({ where: { id }, include });
        if (!user) throw new NotFoundException('Usuario no encontrado');

        const previous = this.mapUser(user);
        if (
          roles && !roles.includes('ADMINISTRADOR') &&
          previous.roles.includes('ADMINISTRADOR') && user.accessStatus === 'ACTIVE' &&
          await this.countOtherActiveAdmins(id, tx) === 0
        ) {
          throw new BadRequestException('El sistema debe conservar al menos un administrador activo');
        }

        const rolesInDb = roles && await this.findRoles(roles, tx);
        const updated = this.mapUser(await tx.user.update({
          where: { id },
          data: {
            firstName,
            lastName,
            username: username?.toLowerCase(),
            userRoles: rolesInDb && {
              deleteMany: { roleId: { notIn: rolesInDb.map((role) => role.id) } },
              create: rolesInDb.filter((role) => !previous.roles.includes(role.name))
                .map((role) => ({ roleId: role.id })),
            },
          },
          include,
        }));

        const profile = ({ firstName, lastName, username, roles }: ReturnType<UsersService['mapUser']>) =>
          ({ firstName, lastName, username, roles });
        await this.auditService.log({
          action: 'USER_UPDATED',
          entity: 'User',
          entityId: id,
          userId: currentUserId,
          details: { roles: updated.roles, previous: profile(previous), updated: profile(updated) },
        }, tx);
        return updated;
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException('El nombre de usuario ya está en uso');
        }
        if (error.code === 'P2034') {
          throw new ConflictException('Se modificaron datos al mismo tiempo. Vuelve a guardar los cambios.');
        }
      }
      throw error;
    }
  }

  private async findRoles(roles: string[], db: Prisma.TransactionClient) {
    const rolesInDb = await db.role.findMany({
      where: { name: { in: parseRoleNames(roles) } },
    });
    if (rolesInDb.length !== roles.length) {
      throw new BadRequestException('Uno o más roles seleccionados no existen en la base de datos');
    }
    return rolesInDb;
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
      const otherActiveAdminsCount = await this.countOtherActiveAdmins(id);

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

  // Antes de desactivar o eliminar un administrador se comprueba si otra
  // cuenta activa conservaría el acceso a la administración del sistema.
  private countOtherActiveAdmins(id: string, db: Prisma.TransactionClient = this.prisma) {
    return db.user.count({
      where: {
        id: { not: id },
        accessStatus: 'ACTIVE',
        userRoles: { some: { role: { name: 'ADMINISTRADOR' } } },
      },
    });
  }

  private mapUser(user: UserWithRoles) {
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
      roles: user.userRoles.map((ur) => ur.role.name),
    };
  }
}
