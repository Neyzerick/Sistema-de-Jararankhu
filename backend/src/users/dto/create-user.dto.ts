import {
  IsString,
  IsNotEmpty,
  MinLength,
  MaxLength,
  IsArray,
  ArrayNotEmpty,
  Matches,
  NotContains,
  IsOptional,
  IsEmail,
} from 'class-validator';
import { Transform } from 'class-transformer';

const trimText = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateUserDto {
  @Transform(trimText)
  @IsString({ message: 'El primer nombre debe ser texto' })
  @IsNotEmpty({ message: 'El primer nombre es obligatorio' })
  @MinLength(2, { message: 'El primer nombre debe tener al menos 2 caracteres' })
  @MaxLength(50, { message: 'El primer nombre no puede exceder 50 caracteres' })
  firstName: string;

  @Transform(trimText)
  @IsString({ message: 'El primer apellido debe ser texto' })
  @IsNotEmpty({ message: 'El primer apellido es obligatorio' })
  @MinLength(2, { message: 'El primer apellido debe tener al menos 2 caracteres' })
  @MaxLength(50, { message: 'El primer apellido no puede exceder 50 caracteres' })
  lastName: string;

  @IsString({ message: 'El nombre de usuario debe ser texto' })
  @IsNotEmpty({ message: 'El nombre de usuario es obligatorio' })
  @MinLength(3, { message: 'El nombre de usuario debe tener al menos 3 caracteres' })
  @MaxLength(30, { message: 'El nombre de usuario no puede exceder 30 caracteres' })
  @NotContains(' ', { message: 'El nombre de usuario debe ser una sola palabra sin espacios' })
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'El nombre de usuario solo puede contener letras, números, puntos, guiones y guiones bajos (sin espacios)',
  })
  username: string;

  @IsArray({ message: 'Debe proporcionar una lista de roles' })
  @ArrayNotEmpty({ message: 'Debe seleccionar al menos un rol' })
  @IsString({ each: true })
  roles: string[];

  @IsOptional()
  @IsEmail({}, { message: 'Debe proporcionar un correo electrónico válido' })
  email?: string;
}
