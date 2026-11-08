import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException('Token no proporcionado');
    }

    let payload: any;
    try {
      payload = this.jwtService.verify(token);
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }

    // Una sesión puede renovarse mientras haya actividad, pero nunca de forma
    // indefinida. El límite absoluto reduce el impacto de un token robado.
    const absoluteTimeoutHours = Number(
      this.configService.get<string>('SESSION_ABSOLUTE_TIMEOUT_HOURS') || '12',
    );
    const maxSessionMs =
      (Number.isFinite(absoluteTimeoutHours) && absoluteTimeoutHours > 0
        ? absoluteTimeoutHours
        : 12) *
      60 *
      60 *
      1000;
    const sessionStartedAt =
      typeof payload.sessionStartedAt === 'number'
        ? payload.sessionStartedAt
        : (payload.iat || 0) * 1000;

    if (!sessionStartedAt || Date.now() - sessionStartedAt > maxSessionMs) {
      throw new UnauthorizedException('La sesión alcanzó su tiempo máximo. Inicia sesión nuevamente');
    }

    // Validación en tiempo real del estado de la cuenta y roles en base de datos
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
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
      sessionStartedAt,
    };

    return true;
  }

  private extractToken(request: any): string | null {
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
