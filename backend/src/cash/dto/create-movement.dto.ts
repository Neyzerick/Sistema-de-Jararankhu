import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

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

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El monto debe tener como máximo dos decimales' })
  @Min(0.01, { message: 'El monto debe ser mayor a 0' })
  @Max(1000000, { message: 'El monto excede el máximo permitido' })
  amount: number;

  @IsString()
  @IsNotEmpty({ message: 'El motivo o concepto es obligatorio' })
  @MaxLength(200, { message: 'El motivo no puede exceder 200 caracteres' })
  reason: string;

  @IsOptional()
  @IsEnum(MovementMethodEnum, {
    message: 'El medio de pago debe ser EFECTIVO o QR',
  })
  method?: MovementMethodEnum;
}
