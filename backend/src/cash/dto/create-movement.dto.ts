import { IsEnum, IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';

export enum CashMovementTypeEnum {
  INGRESO = 'INGRESO',
  EGRESO = 'EGRESO',
}

export class CreateMovementDto {
  @IsEnum(CashMovementTypeEnum, {
    message: 'El tipo de movimiento debe ser INGRESO o EGRESO',
  })
  type: CashMovementTypeEnum;

  @IsNumber()
  @Min(0.01, { message: 'El monto debe ser mayor a 0' })
  amount: number;

  @IsString()
  @IsNotEmpty({ message: 'El motivo o concepto es obligatorio' })
  reason: string;
}
