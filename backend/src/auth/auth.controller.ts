import { Controller, Post, Get, Body, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { ActivateAccountDto } from './dto/activate-account.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { EvaluatePasswordDto } from './dto/evaluate-password.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { CurrentUser } from './decorators/current-user.decorator.js';

// Límite de intentos de inicio de sesión por minuto y por IP.
// En pruebas e2e se eleva para no interferir con los flujos funcionales.
const LOGIN_THROTTLE_LIMIT = process.env.NODE_ENV === 'test' ? 1000 : 5;

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({ default: { limit: LOGIN_THROTTLE_LIMIT, ttl: 60000 } })
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  async logout(@CurrentUser('sub') userId: string) {
    return this.authService.logout(userId);
  }

  @Post('refresh')
  @UseGuards(JwtAuthGuard)
  async refresh(@CurrentUser() user: {
    sub: string;
    username: string;
    email: string;
    roles: string[];
    sessionStartedAt: number;
  }) {
    return this.authService.refreshSession(user);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  async getProfile(@CurrentUser('sub') userId: string) {
    return this.authService.getProfile(userId);
  }

  @Post('activate')
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // Máx 5 intentos de activación por minuto por IP
  async activate(@Body() dto: ActivateAccountDto) {
    return this.authService.activate(dto);
  }

  @Post('forgot-password')
  @Throttle({ default: { limit: 3, ttl: 300000 } }) // Máx 3 solicitudes de recuperación cada 5 minutos por IP
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // Máx 5 intentos de reseteo por minuto por IP
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @CurrentUser('sub') userId: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(userId, dto);
  }

  @Post('evaluate-password')
  @Throttle({ default: { limit: 30, ttl: 60000 } }) // Evita abuso del evaluador de contraseñas
  async evaluatePassword(@Body() dto: EvaluatePasswordDto) {
    return this.authService.evaluatePassword(dto.password);
  }
}
