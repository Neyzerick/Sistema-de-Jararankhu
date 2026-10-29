import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { AUTH_CONSTANTS } from '../auth.constants.js';

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'El token de recuperación es obligatorio' })
  @MaxLength(512, { message: 'El token de recuperación no es válido' })
  token: string;

  @IsString()
  @IsNotEmpty({ message: 'La nueva contraseña es obligatoria' })
  @MinLength(AUTH_CONSTANTS.MIN_PASSWORD_LENGTH, {
    message: `La contraseña debe tener al menos ${AUTH_CONSTANTS.MIN_PASSWORD_LENGTH} caracteres`,
  })
  @MaxLength(AUTH_CONSTANTS.MAX_PASSWORD_LENGTH, {
    message: `La contraseña no puede exceder ${AUTH_CONSTANTS.MAX_PASSWORD_LENGTH} caracteres`,
  })
  password: string;
}
