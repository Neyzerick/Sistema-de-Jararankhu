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

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException('Token no proporcionado');
    }

    let userId: string;
    try {
      const verified: unknown = this.jwtService.verify(token);
      if (typeof verified !== 'object' || verified === null || !('sub' in verified) || typeof verified.sub !== 'string') {
        throw new Error('Payload inválido');
      }
      userId = verified.sub;
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }

    // Validación en tiempo real del estado de la cuenta y roles en base de datos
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

    if (user.accessStatus !== 'ACTIVE') {
      throw new UnauthorizedException(
        'Tu cuenta no se encuentra activa o ha sido desactivada por el administrador',
      );
    }

    // Refrescar roles y datos actualizados en request.user
    request.user = {
      sub: user.id,
      username: user.username,
      email: user.email,
      roles: user.userRoles.map((ur) => ur.role.name),
    };

    return true;
  }

  private extractToken(request: SessionRequest): string | null {
    // 1. Extraer desde Header Authorization: Bearer <token>
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type === 'Bearer' && token) {
      return token;
    }

    // 2. Extraer desde Cookie access_token (soporte híbrido HttpOnly Cookie)
    if (request.cookies?.access_token) {
      return request.cookies.access_token;
    }

    // Fallback: parsear cabecera Cookie directamente si no hay cookie-parser middleware
    if (request.headers.cookie) {
      const match = request.headers.cookie.match(/(?:^|;\s*)access_token=([^;]+)/);
      if (match) {
        return decodeURIComponent(match[1]);
      }
    }

    return null;
  }
}
