import { IsIn, IsNumber, IsOptional, Max, Min } from 'class-validator';
import { MovementSplitDto } from '../../cash/dto/create-movement.dto.js';

export class UpdatePaymentMethodDto extends MovementSplitDto {
  @IsIn(['EFECTIVO', 'QR', 'MIXTO'])
  method: 'EFECTIVO' | 'QR' | 'MIXTO';

  // Si se envía, debe coincidir con el monto registrado del cobro.
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000000)
  amount?: number;
}
