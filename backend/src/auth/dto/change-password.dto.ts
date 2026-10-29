import { IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AUTH_CONSTANTS } from '../auth.constants.js';

export class ChangePasswordDto {
  @IsOptional()
  @IsString()
  @MaxLength(128, { message: 'La contraseña actual no puede exceder 128 caracteres' })
  currentPassword?: string;

  @IsString()
  @IsNotEmpty({ message: 'La nueva contraseña es obligatoria' })
  @MinLength(AUTH_CONSTANTS.MIN_PASSWORD_LENGTH, {
    message: `La nueva contraseña debe tener al menos ${AUTH_CONSTANTS.MIN_PASSWORD_LENGTH} caracteres`,
  })
  @MaxLength(AUTH_CONSTANTS.MAX_PASSWORD_LENGTH, {
    message: `La contraseña no puede exceder ${AUTH_CONSTANTS.MAX_PASSWORD_LENGTH} caracteres`,
  })
  newPassword: string;
}
