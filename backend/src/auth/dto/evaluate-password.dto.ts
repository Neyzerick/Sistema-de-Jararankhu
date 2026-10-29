import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class EvaluatePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  @MaxLength(128, { message: 'La contraseña no puede exceder 128 caracteres' })
  password: string;
}
