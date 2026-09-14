import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class OpenShiftDto {
  @IsNumber()
  @Min(0, { message: 'El fondo inicial de caja no puede ser negativo' })
  initialCash: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
