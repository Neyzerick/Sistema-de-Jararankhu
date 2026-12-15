import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty({ message: 'El usuario o correo es obligatorio' })
  @MaxLength(254, { message: 'El usuario o correo no puede exceder 254 caracteres' })
  username: string;

  @IsString()
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  @MaxLength(128, { message: 'La contraseña no puede exceder 128 caracteres' })
  password: string;

  @IsString()
  @IsNotEmpty({ message: 'Completa la verificación de acceso' })
  @MaxLength(2048, { message: 'La verificación de acceso no es válida' })
  captchaToken: string;
}
