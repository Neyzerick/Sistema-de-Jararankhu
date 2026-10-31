import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export enum PaymentMethodEnum {
  EFECTIVO = 'EFECTIVO',
  QR = 'QR',
  TARJETA = 'TARJETA',
  TRANSFERENCIA = 'TRANSFERENCIA',
  TARJETA_PREPAGO = 'TARJETA_PREPAGO',
  MIXTO = 'MIXTO',
}

const MAX_AMOUNT = 1000000;

export class CreatePaymentDto {
  @IsOptional()
  @IsUUID('all', { message: 'La estadía indicada no es válida' })
  stayId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'El integrante indicado no es válido' })
  stayMemberId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100, { message: 'No se pueden cobrar más de 100 integrantes a la vez' })
  @IsUUID('all', { each: true, message: 'Uno o más integrantes no son válidos' })
  stayMemberIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200, { message: 'No se pueden cobrar más de 200 ítems a la vez' })
  @IsUUID('all', { each: true, message: 'Uno o más ítems de pedido no son válidos' })
  orderItemIds?: string[];

  @IsEnum(PaymentMethodEnum, {
    message: 'El método de pago debe ser EFECTIVO, QR, TARJETA, TRANSFERENCIA, TARJETA_PREPAGO o MIXTO',
  })
  method: PaymentMethodEnum;

  @IsNumber()
  @Min(0.01, { message: 'El monto a pagar debe ser mayor a 0' })
  @Max(MAX_AMOUNT, { message: 'El monto a pagar excede el máximo permitido' })
  amount: number;

  @IsOptional()
  @IsNumber()
  @Min(0, { message: 'El monto en efectivo no puede ser negativo' })
  @Max(MAX_AMOUNT, { message: 'El monto en efectivo excede el máximo permitido' })
  amountCash?: number;

  @IsOptional()
  @IsNumber()
  @Min(0, { message: 'El monto en QR no puede ser negativo' })
  @Max(MAX_AMOUNT, { message: 'El monto en QR excede el máximo permitido' })
  amountQr?: number;

  @IsOptional()
  @IsNumber()
  @Min(0, { message: 'El monto recibido no puede ser negativo' })
  @Max(MAX_AMOUNT, { message: 'El monto recibido excede el máximo permitido' })
  amountReceived?: number;

  @IsOptional()
  isAmountModified?: boolean;

  @IsOptional()
  @IsNumber()
  originalAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'El motivo de modificación no puede exceder 100 caracteres' })
  modificationReason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Las notas no pueden exceder 500 caracteres' })
  notes?: string;
}
