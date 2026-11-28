import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum PaymentMethodEnum {
  EFECTIVO = 'EFECTIVO',
  QR = 'QR',
  MIXTO = 'MIXTO',
}

const MAX_AMOUNT = 1000000;

export class OrderItemPaymentDto {
  @IsUUID('all', { message: 'El ítem de pedido indicado no es válido' })
  orderItemId: string;

  @IsInt({ message: 'La cantidad de productos debe ser un número entero' })
  @Min(0, { message: 'La cantidad de productos no puede ser negativa' })
  @Max(10000, { message: 'La cantidad de productos excede el máximo permitido' })
  quantity: number;

  @IsOptional()
  @IsInt({ message: 'La cantidad de agrandados debe ser un número entero' })
  @Min(0, { message: 'La cantidad de agrandados no puede ser negativa' })
  @Max(10000, { message: 'La cantidad de agrandados excede el máximo permitido' })
  upsizeQuantity?: number;
}

export class CreatePaymentDto {
  @IsOptional()
  @IsString()
  @MaxLength(40000)
  checkoutToken?: string;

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

  /** Cantidades exactas de adicionales a cobrar. Reemplaza progresivamente orderItemIds. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200, { message: 'No se pueden cobrar más de 200 ítems a la vez' })
  @ValidateNested({ each: true })
  @Type(() => OrderItemPaymentDto)
  orderItems?: OrderItemPaymentDto[];

  @IsOptional()
  @IsBoolean()
  includeTvFee?: boolean;

  @IsEnum(PaymentMethodEnum, {
    message: 'El método de pago debe ser EFECTIVO, QR o MIXTO',
  })
  method: PaymentMethodEnum;

  @IsNumber()
  @Min(0, { message: 'El monto a pagar no puede ser negativo' })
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
