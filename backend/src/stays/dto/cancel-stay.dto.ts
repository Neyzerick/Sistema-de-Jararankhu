import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CancelStayDto {
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'El motivo no puede exceder 300 caracteres' })
  reason?: string;
}
