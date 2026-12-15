import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Request } from 'express';

type SessionRequest = Request & {
  cookies?: { access_token?: string };
  user?: { sub: string; username: string; email: string | null; roles: string[] };
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const peticion = contexto.switchToHttp().getRequest<SessionRequest>();
    const token = this.extraerToken(peticion);

    if (!token) {
      throw new UnauthorizedException('Token no proporcionado');
    }

    let idUsuario: string;
    try {
      const datosVerificados: unknown = this.jwtService.verify(token);
      if (typeof datosVerificados !== 'object' || datosVerificados === null || !('sub' in datosVerificados) || typeof datosVerificados.sub !== 'string') {
        throw new Error('Payload inválido');
      }
      idUsuario = datosVerificados.sub;
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }

    // Validación en tiempo real del estado de la cuenta y roles en base de datos
    const usuario = await this.prisma.user.findUnique({
      where: { id: idUsuario },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    if (!usuario) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    if (usuario.accessStatus !== 'ACTIVE') {
      throw new UnauthorizedException(
        'Tu cuenta no se encuentra activa o ha sido desactivada por el administrador',
      );
    }

    // Refrescar roles y datos actualizados en request.user
    peticion.user = {
      sub: usuario.id,
      username: usuario.username,
      email: usuario.email,
      roles: usuario.userRoles.map((ur) => ur.role.name),
    };

    return true;
  }

  private extraerToken(peticion: SessionRequest): string | null {
    // 1. Extraer desde Header Authorization: Bearer <token>
    const [type, token] = peticion.headers.authorization?.split(' ') ?? [];
    if (type === 'Bearer' && token) {
      return token;
    }

    // 2. Extraer desde Cookie access_token (soporte híbrido HttpOnly Cookie)
    if (peticion.cookies?.access_token) {
      return peticion.cookies.access_token;
    }

    // Fallback: parsear cabecera Cookie directamente si no hay cookie-parser middleware
    if (peticion.headers.cookie) {
      const match = peticion.headers.cookie.match(/(?:^|;\s*)access_token=([^;]+)/);
      if (match) {
        return decodeURIComponent(match[1]);
      }
    }

    return null;
  }
}
