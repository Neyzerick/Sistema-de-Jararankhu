import { IsEnum, IsNumber, Max, Min } from 'class-validator';
import { MovementMethodEnum } from './create-movement.dto.js';

/** Corrección de importe o medio de un movimiento manual ya registrado. */
export class UpdateMovementDto {
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El monto debe tener como máximo dos decimales' })
  @Min(0.01, { message: 'El monto debe ser mayor a 0' })
  @Max(1000000, { message: 'El monto excede el máximo permitido' })
  amount: number;

  @IsEnum(MovementMethodEnum, {
    message: 'El medio de pago debe ser EFECTIVO o QR',
  })
  method: MovementMethodEnum;
}
