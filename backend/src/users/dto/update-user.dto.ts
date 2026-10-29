import {
  IsString,
  IsOptional,
  MinLength,
  MaxLength,
  IsEmail,
  NotContains,
  Matches,
} from 'class-validator';

export class UpdateUserDto {
  @IsString()
  @IsOptional()
  @MinLength(2, { message: 'El primer nombre debe tener al menos 2 caracteres' })
  @MaxLength(50)
  firstName?: string;

  @IsString()
  @IsOptional()
  @MinLength(2, { message: 'El primer apellido debe tener al menos 2 caracteres' })
  @MaxLength(50)
  lastName?: string;

  @IsString()
  @IsOptional()
  @MinLength(3, { message: 'El nombre de usuario debe tener al menos 3 caracteres' })
  @MaxLength(30, { message: 'El nombre de usuario no puede exceder 30 caracteres' })
  @NotContains(' ', { message: 'El nombre de usuario debe ser una sola palabra sin espacios' })
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'El nombre de usuario solo puede contener letras, números, puntos, guiones y guiones bajos (sin espacios)',
  })
  username?: string;

  @IsEmail({}, { message: 'Debe ser un correo electrónico válido' })
  @IsOptional()
  email?: string;
}
