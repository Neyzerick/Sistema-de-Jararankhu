import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AUTH_CONSTANTS } from './auth.constants.js';
import { LoginDto } from './dto/login.dto.js';
import { ActivateAccountDto } from './dto/activate-account.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { evaluatePasswordStrength } from './utils/password-strength.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  evaluatePassword(password: string) {
    return evaluatePasswordStrength(password);
  }

  async login(loginDto: LoginDto) {
    const usernameOrEmail = loginDto.username.trim().toLowerCase();

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: usernameOrEmail },
          { email: usernameOrEmail },
        ],
      },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (user.accessStatus === 'PENDING_ACTIVATION') {
      throw new UnauthorizedException(
        'Tu cuenta está pendiente de activación. Contacta al administrador del sistema para obtener tu contraseña temporal.',
      );
    }

    if (user.accessStatus === 'INACTIVE') {
      throw new UnauthorizedException(
        'Tu cuenta se encuentra desactivada. Contacta al administrador del sistema.',
      );
    }

    // Verificar bloqueo temporal por intentos fallidos
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const remainingMs = user.lockedUntil.getTime() - Date.now();
      const remainingMinutes = Math.ceil(remainingMs / 60000);
      throw new UnauthorizedException(
        `Tu cuenta está bloqueada temporalmente por múltiples intentos fallidos. Intenta nuevamente en ${remainingMinutes} minuto${remainingMinutes > 1 ? 's' : ''}.`,
      );
    }

    // Si el bloqueo ya expiró, resetear el contador
    if (user.lockedUntil && user.lockedUntil <= new Date()) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    if (!user.passwordHash) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      const newFailedAttempts = (user.lockedUntil && user.lockedUntil <= new Date())
        ? 1  // Reiniciamos porque el bloqueo expiró
        : user.failedLoginAttempts + 1;

      const updateData: { failedLoginAttempts: number; lockedUntil?: Date } = {
        failedLoginAttempts: newFailedAttempts,
      };

      // Si alcanzó el máximo de intentos, bloquear la cuenta
      if (newFailedAttempts >= AUTH_CONSTANTS.MAX_FAILED_LOGIN_ATTEMPTS) {
        updateData.lockedUntil = new Date(
          Date.now() + AUTH_CONSTANTS.ACCOUNT_LOCK_DURATION_MINUTES * 60 * 1000,
        );

        await this.prisma.user.update({
          where: { id: user.id },
          data: updateData,
        });

        await this.auditService.log({
          action: 'ACCOUNT_LOCKED',
          entity: 'User',
          entityId: user.id,
          userId: user.id,
          details: {
            username: user.username,
            reason: `${newFailedAttempts} intentos fallidos consecutivos`,
            lockedUntil: updateData.lockedUntil.toISOString(),
          },
        });

        throw new UnauthorizedException(
          `Tu cuenta ha sido bloqueada temporalmente por ${AUTH_CONSTANTS.ACCOUNT_LOCK_DURATION_MINUTES} minutos debido a múltiples intentos fallidos.`,
        );
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: updateData,
      });

      const remainingAttempts = AUTH_CONSTANTS.MAX_FAILED_LOGIN_ATTEMPTS - newFailedAttempts;
      throw new UnauthorizedException(
        remainingAttempts > 0
          ? `Credenciales inválidas. Te queda${remainingAttempts === 1 ? '' : 'n'} ${remainingAttempts} intento${remainingAttempts === 1 ? '' : 's'} antes de que tu cuenta sea bloqueada temporalmente.`
          : 'Credenciales inválidas',
      );
    }

    // Login exitoso: resetear contador de intentos fallidos
    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    const roles = user.userRoles.map((ur) => ur.role.name);

    const payload = {
      sub: user.id,
      username: user.username,
      email: user.email,
      roles,
      sessionStartedAt: Date.now(),
    };

    await this.auditService.log({
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      userId: user.id,
      details: { username: user.username },
    });

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        username: user.username,
        firstName: user.firstName ?? '',
        lastName: user.lastName ?? '',
        email: user.email,
        accessStatus: user.accessStatus,
        mustChangePassword: user.mustChangePassword ?? false,
        roles,
      },
    };
  }

  async logout(userId: string) {
    await this.auditService.log({
      action: 'LOGOUT',
      entity: 'User',
      entityId: userId,
      userId,
    });
    return { message: 'Sesión cerrada exitosamente' };
  }

  async refreshSession(user: {
    sub: string;
    username: string;
    email: string;
    roles: string[];
    sessionStartedAt: number;
  }) {
    // JwtAuthGuard ya verificó firma, vencimiento, límite absoluto, estado de
    // cuenta y roles actuales antes de llegar aquí.
    return {
      access_token: this.jwtService.sign({
        sub: user.sub,
        username: user.username,
        email: user.email,
        roles: user.roles,
        sessionStartedAt: user.sessionStartedAt,
      }),
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    return {
      id: user.id,
      username: user.username,
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      email: user.email,
      accessStatus: user.accessStatus,
      mustChangePassword: user.mustChangePassword ?? false,
      roles: user.userRoles.map((ur) => ur.role.name),
    };
  }

  async activate(dto: ActivateAccountDto) {
    const tokenHash = crypto
      .createHash('sha256')
      .update(dto.token)
      .digest('hex');

    const tokenRecord = await this.prisma.activationToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (!tokenRecord) {
      throw new BadRequestException(
        'El enlace de activación es inválido o ha expirado. Solicita uno nuevo al administrador.',
      );
    }

    const user = tokenRecord.user;

    const pwdEval = evaluatePasswordStrength(dto.password);
    if (!pwdEval.isValid) {
      throw new BadRequestException(
        `La contraseña seleccionada es demasiado débil (Nivel: ${pwdEval.level}). ${pwdEval.feedback.join('. ')}. Debe ser al menos nivel intermedio.`,
      );
    }

    const hashedPassword = await bcrypt.hash(
      dto.password,
      AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS,
    );

    await this.prisma.$transaction(async (tx) => {
      const updateResult = await tx.activationToken.updateMany({
        where: {
          id: tokenRecord.id,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });

      if (updateResult.count === 0) {
        throw new BadRequestException(
          'El enlace de activación ya fue utilizado o ha expirado.',
        );
      }

      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: hashedPassword,
          accessStatus: 'ACTIVE',
          mustChangePassword: false,
        },
      });
    });

    await this.auditService.log({
      action: 'USER_ACTIVATED',
      entity: 'User',
      entityId: user.id,
      userId: user.id,
      details: {
        username: user.username,
      },
    });

    return {
      message:
        'Tu cuenta ha sido activada exitosamente. Ya puedes iniciar sesión con tu contraseña.',
    };
  }

  async forgotPassword(_dto: ForgotPasswordDto) {
    return {
      message:
        'Para restablecer tu contraseña, solicita una clave temporal directamente al Administrador del sistema.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = crypto
      .createHash('sha256')
      .update(dto.token)
      .digest('hex');

    const tokenRecord = await this.prisma.passwordResetToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (!tokenRecord) {
      throw new BadRequestException(
        'El enlace de recuperación es inválido o ha expirado. Solicita una nueva clave temporal al Administrador.',
      );
    }

    const user = tokenRecord.user;

    const pwdEval = evaluatePasswordStrength(dto.password);
    if (!pwdEval.isValid) {
      throw new BadRequestException(
        `La nueva contraseña es demasiado débil (Nivel: ${pwdEval.level}). ${pwdEval.feedback.join('. ')}. Debe ser al menos nivel intermedio.`,
      );
    }

    const hashedPassword = await bcrypt.hash(
      dto.password,
      AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS,
    );

    await this.prisma.$transaction(async (tx) => {
      const updateResult = await tx.passwordResetToken.updateMany({
        where: {
          id: tokenRecord.id,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });

      if (updateResult.count === 0) {
        throw new BadRequestException(
          'El enlace de recuperación ya fue utilizado o ha expirado.',
        );
      }

      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: hashedPassword,
          accessStatus: 'ACTIVE',
          mustChangePassword: false,
        },
      });
    });

    await this.auditService.log({
      action: 'PASSWORD_RESET_COMPLETED',
      entity: 'User',
      entityId: user.id,
      userId: user.id,
      details: { username: user.username },
    });

    return {
      message: 'Contraseña restablecida exitosamente. Ya puedes iniciar sesión.',
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (!user.passwordHash) {
      throw new BadRequestException('El usuario aún no ha configurado una contraseña');
    }

    // Si NO tiene la bandera mustChangePassword (es decir, cambio voluntario en dashboard),
    // es obligatorio verificar su contraseña actual.
    // Si mustChangePassword es true (ya inició sesión con la temporal), no es necesario volver a pedirla.
    if (!user.mustChangePassword) {
      if (!dto.currentPassword) {
        throw new BadRequestException('La contraseña actual es obligatoria');
      }
      const isCurrentValid = await bcrypt.compare(
        dto.currentPassword,
        user.passwordHash,
      );
      if (!isCurrentValid) {
        throw new BadRequestException('La contraseña actual es incorrecta');
      }
    } else if (dto.currentPassword) {
      const isCurrentValid = await bcrypt.compare(
        dto.currentPassword,
        user.passwordHash,
      );
      if (!isCurrentValid) {
        throw new BadRequestException('La contraseña temporal es incorrecta');
      }
    }

    // Verificar que la nueva contraseña sea distinta a la actual/temporal
    const isSamePassword = await bcrypt.compare(dto.newPassword, user.passwordHash);
    if (isSamePassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la contraseña temporal actual',
      );
    }

    const pwdEval = evaluatePasswordStrength(dto.newPassword);
    if (!pwdEval.isValid) {
      throw new BadRequestException(
        `La nueva contraseña es demasiado débil (Nivel: ${pwdEval.level}). ${pwdEval.feedback.join('. ')}. Debe ser al menos nivel intermedio (mínimo 8 caracteres combinando al menos 2 tipos de caracteres).`,
      );
    }

    const newPasswordHash = await bcrypt.hash(
      dto.newPassword,
      AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS,
    );

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
      },
    });

    await this.auditService.log({
      action: 'PASSWORD_CHANGED',
      entity: 'User',
      entityId: userId,
      userId,
      details: { username: user.username },
    });

    return {
      message: 'Contraseña actualizada exitosamente',
    };
  }
}
