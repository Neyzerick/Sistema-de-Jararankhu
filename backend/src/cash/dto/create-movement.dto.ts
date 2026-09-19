import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export enum CashMovementTypeEnum {
  INGRESO = 'INGRESO',
  EGRESO = 'EGRESO',
}

export enum MovementMethodEnum {
  EFECTIVO = 'EFECTIVO',
  QR = 'QR',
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

  @IsOptional()
  @IsEnum(MovementMethodEnum, {
    message: 'El medio de pago debe ser EFECTIVO o QR',
  })
  method?: MovementMethodEnum;
}

