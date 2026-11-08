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
  @IsObject({ message: 'El desglose de efectivo debe ser un objeto válido' })
  cashCountDetails?: Record<string, number>;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Las observaciones no pueden exceder 500 caracteres' })
  notes?: string;
}
