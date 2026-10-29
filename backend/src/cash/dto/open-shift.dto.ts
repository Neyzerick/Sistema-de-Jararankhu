import { IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export enum ShiftTypeDto {
  MANANA = 'MANANA',
  TARDE = 'TARDE',
}

export class OpenShiftDto {
  @IsNumber()
  @Min(0, { message: 'El fondo inicial de caja no puede ser negativo' })
  @Max(1000000, { message: 'El fondo inicial de caja excede el máximo permitido' })
  initialCash: number;

  @IsOptional()
  @IsEnum(ShiftTypeDto, { message: 'El tipo de turno debe ser MANANA o TARDE' })
  shiftType?: ShiftTypeDto;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Las notas no pueden exceder 300 caracteres' })
  notes?: string;
}
