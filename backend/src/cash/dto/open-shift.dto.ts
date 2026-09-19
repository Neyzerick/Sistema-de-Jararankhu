import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export enum ShiftTypeDto {
  MANANA = 'MANANA',
  TARDE = 'TARDE',
}

export class OpenShiftDto {
  @IsNumber()
  @Min(0, { message: 'El fondo inicial de caja no puede ser negativo' })
  initialCash: number;

  @IsOptional()
  @IsEnum(ShiftTypeDto, { message: 'El tipo de turno debe ser MANANA o TARDE' })
  shiftType?: ShiftTypeDto;

  @IsOptional()
  @IsString()
  notes?: string;
}

