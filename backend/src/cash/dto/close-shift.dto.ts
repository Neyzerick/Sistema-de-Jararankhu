import {
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CloseShiftDto {
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El efectivo contado debe tener como máximo dos decimales' })
  @Min(0, { message: 'El efectivo contado físicamente no puede ser negativo' })
  @Max(1000000, { message: 'El efectivo contado excede el máximo permitido' })
  actualCash: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El fondo para siguiente turno debe tener como máximo dos decimales' })
  @Min(0, { message: 'El fondo para siguiente turno no puede ser negativo' })
  @Max(1000000, { message: 'El fondo para siguiente turno excede el máximo permitido' })
  cashCarryover?: number;

  @IsOptional()
  @IsObject({ message: 'El desglose de efectivo debe ser un objeto válido' })
  cashCountDetails?: Record<string, number>;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Las observaciones no pueden exceder 500 caracteres' })
  notes?: string;
}
