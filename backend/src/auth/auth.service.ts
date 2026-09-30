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
import { MailService } from '../mail/mail.service.js';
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
    private readonly mailService: MailService,
  ) {}

  evaluatePassword(password: string) {
    return evaluatePasswordStrength(password);
  }

  async login(loginDto: LoginDto) {
    const usernameOrEmail = loginDto.username.trim();

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: usernameOrEmail },
          { email: usernameOrEmail.toLowerCase() },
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
        'Tu cuenta está pendiente de activación. Revisa tu correo electrónico para establecer tu contraseña.',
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
        email: user.email,
        accessStatus: user.accessStatus,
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
      email: user.email,
      accessStatus: user.accessStatus,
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
        `La contraseña seleccionada es demasiado débil (Nivel: ${pwdEval.level}). ${pwdEval.feedback.join('. ')}. Debe ser al menos nivel intermedio (mínimo 8 caracteres combinando al menos 2 tipos de caracteres).`,
      );
    }

    const hashedPassword = await bcrypt.hash(
      dto.password,
      AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS,
    );

    // Operación atómica para prevenir condiciones de carrera (race conditions)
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
        email: user.email,
      },
    });

    return {
      message:
        'Tu cuenta ha sido activada exitosamente. Ya puedes iniciar sesión con tu contraseña.',
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.toLowerCase().trim();
    const genericResponse = {
      message:
        'Si existe una cuenta asociada a este correo, recibirás instrucciones para restablecer tu contraseña.',
    };

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    // Prevención de enumeración de usuarios y mitigación de timing attacks
    if (!user || user.accessStatus === 'INACTIVE') {
      crypto.createHash('sha256').update(crypto.randomBytes(32)).digest('hex');
      await new Promise((resolve) => setTimeout(resolve, 25));
      return genericResponse;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');
    const expiresAt = new Date(
      Date.now() +
        AUTH_CONSTANTS.PASSWORD_RESET_TOKEN_EXPIRATION_HOURS * 60 * 60 * 1000,
    );

    // Invalidar tokens previos de recuperación para este usuario
    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await this.mailService.sendPasswordResetEmail(user.email, user.username, rawToken);

    await this.auditService.log({
      action: 'PASSWORD_RESET_REQUESTED',
      entity: 'User',
      entityId: user.id,
      userId: user.id,
      details: { email: user.email },
    });

    return genericResponse;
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
        'El enlace de recuperación es inválido o ha expirado. Por favor, solicita uno nuevo.',
      );
    }

    const user = tokenRecord.user;

    const pwdEval = evaluatePasswordStrength(dto.password);
    if (!pwdEval.isValid) {
      throw new BadRequestException(
        `La nueva contraseña es demasiado débil (Nivel: ${pwdEval.level}). ${pwdEval.feedback.join('. ')}. Debe ser al menos nivel intermedio (mínimo 8 caracteres combinando al menos 2 tipos de caracteres).`,
      );
    }

    const hashedPassword = await bcrypt.hash(
      dto.password,
      AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS,
    );

    // Operación atómica para prevenir condiciones de carrera (race conditions)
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

    const isCurrentValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );

    if (!isCurrentValid) {
      throw new BadRequestException('La contraseña actual es incorrecta');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la actual',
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
      data: { passwordHash: newPasswordHash },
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
