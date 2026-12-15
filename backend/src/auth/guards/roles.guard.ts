import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(contexto: ExecutionContext): boolean {
    const rolesRequeridos = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);

    if (!rolesRequeridos || rolesRequeridos.length === 0) {
      return true;
    }

    const { user: usuario } = contexto.switchToHttp().getRequest();

    if (!usuario?.roles) {
      throw new ForbiddenException('No tiene roles asignados');
    }

    const tieneRol = rolesRequeridos.some((role) => usuario.roles.includes(role));

    if (!tieneRol) {
      throw new ForbiddenException('No tiene permisos para esta operación');
    }

    return true;
  }
}
