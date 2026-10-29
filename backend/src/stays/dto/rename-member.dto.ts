import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class RenameMemberDto {
  @IsString({ message: 'El nombre debe ser texto' })
  @IsNotEmpty({ message: 'El nombre del integrante es obligatorio' })
  @MinLength(1)
  @MaxLength(50, { message: 'El nombre no puede exceder 50 caracteres' })
  name: string;
}
