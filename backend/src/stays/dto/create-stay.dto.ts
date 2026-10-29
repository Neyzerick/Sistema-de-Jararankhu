import { IsArray, IsInt, IsOptional, IsString, Max, MaxLength, Min, ArrayMaxSize } from 'class-validator';

export class CreateStayDto {
  @IsString()
  @IsOptional()
  @MaxLength(100, { message: 'El nombre del cliente no puede exceder 100 caracteres' })
  clientName?: string;

  @IsInt()
  @Min(1, { message: 'Debe ingresar al menos 1 persona' })
  @Max(100, { message: 'El número de personas no puede exceder 100' })
  peopleCount: number;

  @IsString()
  @IsOptional()
  @MaxLength(40, { message: 'La hora de inicio no es válida' })
  startTime?: string; // Formato 24h ej. "14:15" o ISO

  @IsInt()
  @Min(1)
  @Max(12, { message: 'Las horas solicitadas no pueden exceder 12' })
  @IsOptional()
  requestedHours?: number; // Opcional (por defecto 1, cronómetro abierto)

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
