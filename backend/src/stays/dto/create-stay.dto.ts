import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, ArrayMaxSize } from 'class-validator';

export class CreateStayDto {
  @IsString()
  @IsOptional()
  @MaxLength(100, { message: 'El nombre del cliente no puede exceder 100 caracteres' })
  clientName?: string;

  @IsInt()
  @Min(1, { message: 'Debe ingresar al menos 1 persona' })
  @Max(100, { message: 'El número de personas no puede exceder 100' })
  peopleCount: number;

  @IsInt()
  @Min(0, { message: 'Las horas solicitadas no pueden ser menores a 0' })
  @Max(12, { message: 'Las horas solicitadas no pueden exceder 12' })
  @IsOptional()
  requestedHours?: number; // Opcional (0 para ventas externas sin tiempo, 1 por defecto para sala)

  @IsBoolean()
  @IsOptional()
  usesTv?: boolean;

  @IsArray()
  @ArrayMaxSize(100, { message: 'No se pueden registrar más de 100 integrantes' })
  @IsString({ each: true })
  @MaxLength(50, { each: true, message: 'El nombre de un integrante no puede exceder 50 caracteres' })
  @IsOptional()
  memberNames?: string[];

  @IsString()
  @IsOptional()
  @MaxLength(300, { message: 'Las notas no pueden exceder 300 caracteres' })
  notes?: string;
}
