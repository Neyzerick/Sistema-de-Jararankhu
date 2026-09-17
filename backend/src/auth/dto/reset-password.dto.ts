import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { AUTH_CONSTANTS } from '../auth.constants.js';

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'El token de recuperación es obligatorio' })
  token: string;

  @IsString()
  @IsNotEmpty({ message: 'La nueva contraseña es obligatoria' })
  @MinLength(AUTH_CONSTANTS.MIN_PASSWORD_LENGTH, {
    message: `La contraseña debe tener al menos ${AUTH_CONSTANTS.MIN_PASSWORD_LENGTH} caracteres`,
  })
  password: string;
}
