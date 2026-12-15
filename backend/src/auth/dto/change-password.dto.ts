import { IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CONSTANTES_AUTENTICACION } from '../auth.constants.js';

export class ChangePasswordDto {
  @IsOptional()
  @IsString()
  @MaxLength(128, { message: 'La contraseña actual no puede exceder 128 caracteres' })
  currentPassword?: string;

  @IsString()
  @IsNotEmpty({ message: 'La nueva contraseña es obligatoria' })
  @MinLength(CONSTANTES_AUTENTICACION.LONGITUD_MINIMA_CLAVE, {
    message: `La nueva contraseña debe tener al menos ${CONSTANTES_AUTENTICACION.LONGITUD_MINIMA_CLAVE} caracteres`,
  })
  @MaxLength(CONSTANTES_AUTENTICACION.LONGITUD_MAXIMA_CLAVE, {
    message: `La contraseña no puede exceder ${CONSTANTES_AUTENTICACION.LONGITUD_MAXIMA_CLAVE} caracteres`,
  })
  newPassword: string;
}
