import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Controller, Post, Get, Body, UseGuards, Inject, Req, Header, Query } from '@nestjs/common';
import type { Request } from 'express';
import { obtenerContextoDeAcceso } from './access-context.js';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { LoginCaptchaService } from './login-captcha.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { EvaluatePasswordDto } from './dto/evaluate-password.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { CurrentUser } from './decorators/current-user.decorator.js';

// Límite de intentos de inicio de sesión por minuto y por IP.
// En pruebas e2e se eleva para no interferir con los flujos funcionales.
const LOGIN_THROTTLE_LIMIT = process.env.NODE_ENV === 'test' ? 1000 : 5;

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(LoginCaptchaService) private readonly captcha: LoginCaptchaService,
  ) {}

  @Get('login-captcha')
  @Header('Cache-Control', 'no-store')
  getLoginCaptcha(@Query('replace') replace?: string) {
    return this.captcha.crearReto(replace);
  }

  @Post('login')
  @ApiOperation({ summary: 'Iniciar sesión', description: 'Requiere usuario o correo, contraseña y el código del reto de acceso.' })
  @Throttle({ default: { limit: LOGIN_THROTTLE_LIMIT, ttl: 60000 } })
  async login(@Body() loginDto: LoginDto, @Req() req: Request) {
    // El contador de contraseñas fallidas solo interviene después de verificar el CAPTCHA.
    this.captcha.verificarReto(loginDto.captchaToken);
    return this.authService.iniciarSesion({ username: loginDto.username, password: loginDto.password }, obtenerContextoDeAcceso(req));
  }

  @Post('logout')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async logout(@CurrentUser('sub') userId: string, @CurrentUser('username') username: string, @Req() req: Request) {
    return this.authService.cerrarSesion(userId, username, obtenerContextoDeAcceso(req));
  }

  @Post('refresh')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async refresh(@CurrentUser() user: {
    sub: string;
    username: string;
    email: string | null;
    roles: string[];
  }) {
    return this.authService.refreshSession(user);
  }

  @Get('profile')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getProfile(@CurrentUser('sub') userId: string) {
    return this.authService.getProfile(userId);
  }

  @Post('change-password')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @CurrentUser('sub') userId: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.cambiarContrasena(userId, dto);
  }

  @Post('evaluate-password')
  @Throttle({ default: { limit: 30, ttl: 60000 } }) // Evita abuso del evaluador de contraseñas
  async evaluatePassword(@Body() dto: EvaluatePasswordDto) {
    return this.authService.evaluatePassword(dto.password);
  }
}
