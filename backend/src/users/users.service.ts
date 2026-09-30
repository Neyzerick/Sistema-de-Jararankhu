import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { MailService } from '../mail/mail.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { AssignRolesDto } from './dto/assign-roles.dto.js';

const VALID_ROLES = ['ADMINISTRADOR', 'CAJERO', 'MESERO', 'COCINERO'] as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly mailService: MailService,
  ) {}

  async create(createUserDto: CreateUserDto, currentUserId?: string) {
    const username = createUserDto.username.trim();
    const email = createUserDto.email.toLowerCase().trim();

    const existingUsername = await this.prisma.user.findUnique({
      where: { username },
    });
    if (existingUsername) {
      throw new ConflictException('El nombre de usuario ya está en uso');
    }

    const existingEmail = await this.prisma.user.findUnique({
      where: { email },
    });
    if (existingEmail) {
      throw new ConflictException('El correo electrónico ya está registrado');
    }

    // Validar roles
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
      throw new BadRequestException(
        'Uno o más roles seleccionados no existen en la base de datos',
      );
    }

    // Generar token seguro para activación
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 horas de vigencia

    const user = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          username,
          email,
          accessStatus: 'PENDING_ACTIVATION',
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

      await tx.activationToken.create({
        data: {
          userId: createdUser.id,
          tokenHash,
          expiresAt,
        },
      });

      return createdUser;
    });

    await this.mailService.sendActivationEmail(user.email, user.username, rawToken);

    await this.auditService.log({
      action: 'USER_CREATED',
      entity: 'User',
      entityId: user.id,
      userId: currentUserId,
      details: {
        username: user.username,
        email: user.email,
        roles: createUserDto.roles,
        accessStatus: 'PENDING_ACTIVATION',
      },
    });

    await this.auditService.log({
      action: 'USER_ACTIVATION_SENT',
      entity: 'User',
      entityId: user.id,
      userId: currentUserId,
      details: { email: user.email },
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

    const dataToUpdate: any = {};

    if (updateUserDto.username && updateUserDto.username.trim() !== user.username) {
      const existing = await this.prisma.user.findUnique({
        where: { username: updateUserDto.username.trim() },
      });
      if (existing) {
        throw new ConflictException('El nombre de usuario ya está en uso');
      }
      dataToUpdate.username = updateUserDto.username.trim();
    }

    if (updateUserDto.email && updateUserDto.email.toLowerCase().trim() !== user.email) {
      const existing = await this.prisma.user.findUnique({
        where: { email: updateUserDto.email.toLowerCase().trim() },
      });
      if (existing) {
        throw new ConflictException('El correo electrónico ya está registrado');
      }
      dataToUpdate.email = updateUserDto.email.toLowerCase().trim();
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
        updatedFields: Object.keys(dataToUpdate),
      },
    });

    return this.mapUser(updated);
  }

  async toggleActive(id: string, currentUserId?: string) {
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

    // Protección 1: No permitir que un admin se desactive a sí mismo
    if (id === currentUserId) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    }

    const isCurrentAdmin = user.userRoles.some(
      (ur) => ur.role.name === 'ADMINISTRADOR',
    );

    // Si se intenta desactivar a un administrador, validar que quede al menos otro activo
    if (user.accessStatus === 'ACTIVE' && isCurrentAdmin) {
      const otherActiveAdminsCount = await this.prisma.user.count({
        where: {
          id: { not: id },
          accessStatus: 'ACTIVE',
          userRoles: {
            some: {
              role: { name: 'ADMINISTRADOR' },
            },
          },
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
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    await this.auditService.log({
      action: newStatus === 'ACTIVE' ? 'USER_ACTIVATED_BY_ADMIN' : 'USER_DEACTIVATED',
      entity: 'User',
      entityId: updated.id,
      userId: currentUserId,
      details: { accessStatus: newStatus },
    });

    return this.mapUser(updated);
  }

  async resendActivation(id: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (user.accessStatus !== 'PENDING_ACTIVATION') {
      throw new BadRequestException(
        'El usuario ya se encuentra activo o no está pendiente de activación',
      );
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    // Invalidar tokens previos pendientes
    await this.prisma.activationToken.updateMany({
      where: { userId: id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await this.prisma.activationToken.create({
      data: {
        userId: id,
        tokenHash,
        expiresAt,
      },
    });

    await this.mailService.sendActivationEmail(user.email, user.username, rawToken);

    await this.auditService.log({
      action: 'ACTIVATION_RESENT',
      entity: 'User',
      entityId: user.id,
      userId: currentUserId,
      details: { email: user.email },
    });

    return {
      message: `Enlace de activación reenviado con éxito al correo ${user.email}`,
    };
  }

  async resetAccess(id: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 horas

    // Invalidar tokens previos de recuperación para este usuario
    await this.prisma.passwordResetToken.updateMany({
      where: { userId: id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await this.prisma.passwordResetToken.create({
      data: {
        userId: id,
        tokenHash,
        expiresAt,
      },
    });

    await this.mailService.sendPasswordResetEmail(user.email, user.username, rawToken);

    await this.auditService.log({
      action: 'PASSWORD_RESET_BY_ADMIN',
      entity: 'User',
      entityId: user.id,
      userId: currentUserId,
      details: { email: user.email },
    });

    return {
      message: `Se enviaron instrucciones de restablecimiento de contraseña al correo ${user.email}`,
    };
  }

  async assignRoles(id: string, assignRolesDto: AssignRolesDto, currentUserId?: string) {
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

    for (const roleName of assignRolesDto.roles) {
      if (!VALID_ROLES.includes(roleName as any)) {
        throw new BadRequestException(`Rol no válido: ${roleName}`);
      }
    }

    const willHaveAdmin = assignRolesDto.roles.includes('ADMINISTRADOR');
    const currentlyHasAdmin = user.userRoles.some(
      (ur) => ur.role.name === 'ADMINISTRADOR',
    );

    // Protección: no permitir remover el rol de administrador si es el único
    if (currentlyHasAdmin && !willHaveAdmin) {
      const otherActiveAdminsCount = await this.prisma.user.count({
        where: {
          id: { not: id },
          accessStatus: 'ACTIVE',
          userRoles: {
            some: {
              role: { name: 'ADMINISTRADOR' },
            },
          },
        },
      });

      if (otherActiveAdminsCount === 0) {
        throw new BadRequestException(
          'No puedes remover el rol de administrador a este usuario porque es el único administrador activo del sistema',
        );
      }
    }

    const rolesInDb = await this.prisma.role.findMany({
      where: {
        name: { in: assignRolesDto.roles as any },
      },
    });

    if (rolesInDb.length !== assignRolesDto.roles.length) {
      throw new BadRequestException(
        'Uno o más roles seleccionados no existen en la base de datos',
      );
    }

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
      action: 'USER_ROLES_UPDATED',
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

  async remove(id: string, currentUserId: string) {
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

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (id === currentUserId) {
      throw new BadRequestException('No puedes eliminar tu propia cuenta de usuario');
    }

    const isCurrentAdmin = user.userRoles.some(
      (ur) => ur.role.name === 'ADMINISTRADOR',
    );

    if (isCurrentAdmin) {
      const otherActiveAdminsCount = await this.prisma.user.count({
        where: {
          id: { not: id },
          accessStatus: 'ACTIVE',
          userRoles: {
            some: {
              role: { name: 'ADMINISTRADOR' },
            },
          },
        },
      });

      if (otherActiveAdminsCount === 0) {
        throw new BadRequestException(
          'No es posible eliminar a este usuario porque es el único administrador activo del sistema',
        );
      }
    }

    // Comprobación de integridad referencial y auditoría financiera
    const hasTransactions =
      user._count.stays > 0 ||
      user._count.openedCashShifts > 0 ||
      user._count.cashMovements > 0 ||
      user._count.payments > 0;

    if (hasTransactions) {
      throw new ConflictException(
        `No es posible eliminar físicamente al usuario @${user.username} porque tiene registros históricos vinculados (estadías, turnos de caja o pagos) requeridos para trazabilidad contable y auditoría. Puedes cambiar su estado a INACTIVO para revocar su acceso.`,
      );
    }

    // Eliminación limpia (tokens y user_roles se eliminan por Cascade)
    await this.prisma.user.delete({
      where: { id },
    });

    await this.auditService.log({
      action: 'USER_DELETED',
      entity: 'User',
      entityId: id,
      userId: currentUserId,
      details: {
        username: user.username,
        email: user.email,
        roles: user.userRoles.map((ur) => ur.role.name),
      },
    });

    return {
      message: `Usuario @${user.username} eliminado exitosamente del sistema`,
    };
  }

  private mapUser(user: any) {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      accessStatus: user.accessStatus,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      roles: user.userRoles?.map((ur: any) => ur.role.name) ?? [],
    };
  }
}
