import { IsNumber, Max, Min } from 'class-validator';

export class UpdateInitialCashDto {
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El saldo anterior debe tener como máximo dos decimales' })
  @Min(0, { message: 'El saldo anterior no puede ser negativo' })
  @Max(1000000, { message: 'El saldo anterior excede el máximo permitido' })
  initialCash: number;
}
