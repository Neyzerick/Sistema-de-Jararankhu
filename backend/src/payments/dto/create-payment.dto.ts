import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export enum PaymentMethodEnum {
  EFECTIVO = 'EFECTIVO',
  QR = 'QR',
  TARJETA = 'TARJETA',
  TRANSFERENCIA = 'TRANSFERENCIA',
}

export class CreatePaymentDto {
  @IsOptional()
  @IsString()
  stayId?: string;

  @IsEnum(PaymentMethodEnum, {
    message: 'El método de pago debe ser EFECTIVO, QR, TARJETA o TRANSFERENCIA',
  })
  method: PaymentMethodEnum;

  @IsNumber()
  @Min(0.01, { message: 'El monto a pagar debe ser mayor a 0' })
  amount: number;

  @IsOptional()
  @IsNumber()
  @Min(0, { message: 'El monto recibido no puede ser negativo' })
  amountReceived?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
