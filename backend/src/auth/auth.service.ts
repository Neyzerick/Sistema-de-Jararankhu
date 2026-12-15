import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CONSTANTES_AUTENTICACION } from './auth.constants.js';
import { LoginDto } from './dto/login.dto.js';
import type { AuditLogParams } from '../audit/audit.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { evaluarFortalezaClave } from './utils/password-strength.js';
import type { RoleName, User } from '@prisma/client';

// El inicio de sesión y la consulta del perfil exponen los mismos campos.
// Se eligen explícitamente para mantener los datos de autenticación en el servidor.
function crearPerfilDeSesion(user: User, roles: RoleName[]) {
  return {
    id: user.id,
    username: user.username,
    firstName: user.firstName ?? '',
    lastName: user.lastName ?? '',
    email: user.email,
    accessStatus: user.accessStatus,
    mustChangePassword: user.mustChangePassword ?? false,
    roles,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  evaluatePassword(password: string) {
    return evaluarFortalezaClave(password);
  }

  async iniciarSesion(
    datosDeIngreso: Pick<LoginDto, 'username' | 'password'>,
    contextoDeAcceso: Pick<AuditLogParams, 'clientIp' | 'browser'> = {},
  ) {
    const usuarioOCorreo = datosDeIngreso.username.trim().toLowerCase();

    const usuario = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: usuarioOCorreo },
          { email: usuarioOCorreo },
        ],
      },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    if (!usuario) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (usuario.accessStatus === 'INACTIVE') {
      throw new UnauthorizedException(
        'Tu cuenta se encuentra desactivada. Contacta al administrador del sistema.',
      );
    }

    // Verificar bloqueo temporal por intentos fallidos
    if (usuario.lockedUntil && usuario.lockedUntil > new Date()) {
      const milisegundosRestantes = usuario.lockedUntil.getTime() - Date.now();
      const minutosRestantes = Math.ceil(milisegundosRestantes / 60000);
      throw new UnauthorizedException({
        code: 'LOGIN_ACCOUNT_LOCKED',
        message: `Tu cuenta está bloqueada temporalmente por múltiples intentos fallidos. Intenta nuevamente en ${minutosRestantes} minuto${minutosRestantes > 1 ? 's' : ''}.`,
        retryAfterMs: milisegundosRestantes,
      });
    }

    // Si el bloqueo ya expiró, reiniciar el contador.
    if (usuario.lockedUntil && usuario.lockedUntil <= new Date()) {
      await this.prisma.user.update({
        where: { id: usuario.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    if (!usuario.passwordHash) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const claveValida = await bcrypt.compare(
      datosDeIngreso.password,
      usuario.passwordHash,
    );

    if (!claveValida) {
      const intentosFallidos = (usuario.lockedUntil && usuario.lockedUntil <= new Date())
        ? 1  // Reiniciamos porque el bloqueo expiró
        : usuario.failedLoginAttempts + 1;

      const datosDeBloqueo: { failedLoginAttempts: number; lockedUntil?: Date } = {
        failedLoginAttempts: intentosFallidos,
      };

      // Si alcanzó el máximo de intentos, bloquear la cuenta
      if (intentosFallidos >= CONSTANTES_AUTENTICACION.MAXIMO_INTENTOS_FALLIDOS) {
        datosDeBloqueo.lockedUntil = new Date(
          Date.now() + CONSTANTES_AUTENTICACION.MINUTOS_DE_BLOQUEO * 60 * 1000,
        );

        await this.prisma.user.update({
          where: { id: usuario.id },
          data: datosDeBloqueo,
        });

        await this.auditService.log({
          action: 'ACCOUNT_LOCKED',
          entity: 'User',
          entityId: usuario.id,
          userId: usuario.id,
          details: {
            username: usuario.username,
            reason: `${intentosFallidos} intentos fallidos consecutivos`,
            lockedUntil: datosDeBloqueo.lockedUntil.toISOString(),
          },
        });

        throw new UnauthorizedException({
          code: 'LOGIN_ACCOUNT_LOCKED',
          message: `Tu cuenta ha sido bloqueada temporalmente por ${CONSTANTES_AUTENTICACION.MINUTOS_DE_BLOQUEO} minutos debido a múltiples intentos fallidos.`,
          retryAfterMs: Math.max(0, datosDeBloqueo.lockedUntil.getTime() - Date.now()),
        });
      }

      await this.prisma.user.update({
        where: { id: usuario.id },
        data: datosDeBloqueo,
      });

      const intentosRestantes = CONSTANTES_AUTENTICACION.MAXIMO_INTENTOS_FALLIDOS - intentosFallidos;
      throw new UnauthorizedException({
        code: 'LOGIN_ATTEMPTS_REMAINING',
        message: `Credenciales inválidas. Te queda${intentosRestantes === 1 ? '' : 'n'} ${intentosRestantes} intento${intentosRestantes === 1 ? '' : 's'} antes de que tu cuenta sea bloqueada temporalmente.`,
      });
    }

    // Al iniciar sesión correctamente, reiniciar el contador de intentos fallidos.
    if (usuario.failedLoginAttempts > 0 || usuario.lockedUntil) {
      await this.prisma.user.update({
        where: { id: usuario.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    const roles = usuario.userRoles.map((ur) => ur.role.name);

    const datosDeSesion = {
      sub: usuario.id,
      username: usuario.username,
      email: usuario.email,
      roles,
    };

    await this.auditService.log({
      action: 'LOGIN',
      ...contextoDeAcceso,
      entity: 'User',
      entityId: usuario.id,
      userId: usuario.id,
      details: { username: usuario.username },
    });

    return {
      access_token: this.jwtService.sign(datosDeSesion),
      user: crearPerfilDeSesion(usuario, roles),
    };
  }

  async cerrarSesion(idUsuario: string, nombreUsuario: string, contextoDeAcceso: Pick<AuditLogParams, 'clientIp' | 'browser'>) {
    await this.auditService.log({
      action: 'LOGOUT',
      ...contextoDeAcceso,
      details: { username: nombreUsuario },
      entity: 'User',
      entityId: idUsuario,
      userId: idUsuario,
    });
    return { message: 'Sesión cerrada exitosamente' };
  }

  async refreshSession(user: {
    sub: string;
    username: string;
    email: string | null;
    roles: string[];
  }) {
    // JwtAuthGuard ya verificó firma, vencimiento, estado de
    // cuenta y roles actuales antes de llegar aquí.
    return {
      access_token: this.jwtService.sign({
        sub: user.sub,
        username: user.username,
        email: user.email,
        roles: user.roles,
      }),
    };
  }

  async getProfile(userId: string) {
    const usuario = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    if (!usuario) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    return crearPerfilDeSesion(usuario, usuario.userRoles.map((ur) => ur.role.name));
  }

  async cambiarContrasena(idUsuario: string, dto: ChangePasswordDto) {
    const usuario = await this.prisma.user.findUnique({
      where: { id: idUsuario },
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (!usuario.passwordHash) {
      throw new BadRequestException('El usuario aún no ha configurado una contraseña');
    }

    // Si NO tiene la bandera mustChangePassword (es decir, cambio voluntario en dashboard),
    // es obligatorio verificar su contraseña actual.
    // Si mustChangePassword es true (ya inició sesión con la temporal), no es necesario volver a pedirla.
    if (!usuario.mustChangePassword) {
      if (!dto.currentPassword) {
        throw new BadRequestException('La contraseña actual es obligatoria');
      }
      const claveActualValida = await bcrypt.compare(
        dto.currentPassword,
        usuario.passwordHash,
      );
      if (!claveActualValida) {
        throw new BadRequestException('La contraseña actual es incorrecta');
      }
    } else if (dto.currentPassword) {
      const claveActualValida = await bcrypt.compare(
        dto.currentPassword,
        usuario.passwordHash,
      );
      if (!claveActualValida) {
        throw new BadRequestException('La contraseña temporal es incorrecta');
      }
    }

    // Verificar que la nueva contraseña sea distinta a la actual/temporal
    const mismaClave = await bcrypt.compare(dto.newPassword, usuario.passwordHash);
    if (mismaClave) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la contraseña temporal actual',
      );
    }

    const evaluacionDeClave = evaluarFortalezaClave(dto.newPassword);
    if (!evaluacionDeClave.isValid) {
      throw new BadRequestException(
        `La nueva contraseña es demasiado débil (Nivel: ${evaluacionDeClave.level}). ${evaluacionDeClave.feedback.join('. ')}. Debe ser al menos nivel intermedio (mínimo 8 caracteres combinando al menos 2 tipos de caracteres).`,
      );
    }

    const hashNuevaClave = await bcrypt.hash(
      dto.newPassword,
      CONSTANTES_AUTENTICACION.RONDAS_BCRYPT,
    );

    await this.prisma.user.update({
      where: { id: idUsuario },
      data: {
        passwordHash: hashNuevaClave,
        mustChangePassword: false,
      },
    });

    await this.auditService.log({
      action: 'PASSWORD_CHANGED',
      entity: 'User',
      entityId: idUsuario,
      userId: idUsuario,
      details: { username: usuario.username },
    });

    return {
      message: 'Contraseña actualizada exitosamente',
    };
  }
}
