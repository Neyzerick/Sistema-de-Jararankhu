import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class ExtendTimeDto {
  @Type(() => Number)
  @IsInt({ message: 'Las horas adicionales deben ser un número entero' })
  @Min(1, { message: 'Debe extender al menos 1 hora' })
  @Max(12, { message: 'No se puede extender más de 12 horas en una sola operación' })
  additionalHours: number;
}
