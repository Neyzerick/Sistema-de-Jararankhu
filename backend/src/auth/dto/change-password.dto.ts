import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { AUTH_CONSTANTS } from '../auth.constants.js';

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'La contraseña actual es obligatoria' })
  currentPassword: string;

  @IsString()
  @IsNotEmpty({ message: 'La nueva contraseña es obligatoria' })
  @MinLength(AUTH_CONSTANTS.MIN_PASSWORD_LENGTH, {
    message: `La nueva contraseña debe tener al menos ${AUTH_CONSTANTS.MIN_PASSWORD_LENGTH} caracteres`,
  })
  newPassword: string;
}
