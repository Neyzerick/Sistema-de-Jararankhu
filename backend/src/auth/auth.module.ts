import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { LoginCaptchaService } from './login-captcha.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { AuditModule } from '../audit/audit.module.js';
import { CONSTANTES_AUTENTICACION } from './auth.constants.js';
import type { SignOptions } from 'jsonwebtoken';

@Module({
  imports: [
    AuditModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET');
        if (!secret) {
          throw new Error('JWT_SECRET must be defined in environment variables');
        }
        return {
          secret,
          signOptions: {
            algorithm: CONSTANTES_AUTENTICACION.ALGORITMO_JWT,
            // Cada JWT representa la ventana máxima de inactividad. El BFF lo
            // renueva tras actividad autenticada, por lo que no se duplica esta
            // duración en el frontend.
            expiresIn: (configService.get<string>('SESSION_IDLE_TIMEOUT') || '1h') as SignOptions['expiresIn'],
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, LoginCaptchaService, JwtAuthGuard, RolesGuard],
  exports: [JwtAuthGuard, RolesGuard, JwtModule],
})
export class AuthModule {}
