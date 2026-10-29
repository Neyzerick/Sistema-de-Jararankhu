import { IsEnum } from 'class-validator';

export enum OrderItemStatusEnum {
  PENDIENTE = 'PENDIENTE',
  EN_PREPARACION = 'EN_PREPARACION',
  LISTO = 'LISTO',
  ENTREGADO = 'ENTREGADO',
  CANCELADO = 'CANCELADO',
}

export class UpdateItemStatusDto {
  @IsEnum(OrderItemStatusEnum, {
    message:
      'El estado debe ser PENDIENTE, EN_PREPARACION, LISTO, ENTREGADO o CANCELADO',
  })
  status: OrderItemStatusEnum;
}
