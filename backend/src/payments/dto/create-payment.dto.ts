import {
  IsArray,
  IsEnum,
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
  TARJETA_PREPAGO = 'TARJETA_PREPAGO',
}

export class CreatePaymentDto {
  @IsOptional()
  @IsString()
  stayId?: string;

  @IsOptional()
  @IsString()
  stayMemberId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  stayMemberIds?: string[];

  @IsEnum(PaymentMethodEnum, {
    message: 'El método de pago debe ser EFECTIVO, QR, TARJETA, TRANSFERENCIA o TARJETA_PREPAGO',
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
