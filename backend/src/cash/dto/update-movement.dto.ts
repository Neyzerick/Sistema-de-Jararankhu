import { IsEnum, IsNumber, Max, Min } from 'class-validator';
import { MovementMethodEnum, MovementSplitDto } from './create-movement.dto.js';

/** Corrección del medio o del reparto de un movimiento manual ya registrado. */
export class UpdateMovementDto extends MovementSplitDto {
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El monto debe tener como máximo dos decimales' })
  @Min(0.01, { message: 'El monto debe ser mayor a 0' })
  @Max(1000000, { message: 'El monto excede el máximo permitido' })
  amount: number; // Debe coincidir con el importe registrado.

  @IsEnum(MovementMethodEnum, {
    message: 'El medio de pago debe ser EFECTIVO, QR o MIXTO',
  })
  method: MovementMethodEnum;
}
