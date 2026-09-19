import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CloseShiftDto {
  @IsNumber()
  @Min(0, { message: 'El efectivo contado físicamente no puede ser negativo' })
  actualCash: number;

  @IsOptional()
  cashCountDetails?: Record<string, number>;

  @IsOptional()
  @IsString()
  notes?: string;
}

