import { IsIn, IsOptional } from 'class-validator';

export const KITCHEN_STATUS_FILTERS = [
  'ALL',
  'PENDIENTE',
  'EN_PREPARACION',
  'LISTO',
  'ENTREGADO',
  'CANCELADO',
] as const;

export type KitchenStatusFilter = (typeof KITCHEN_STATUS_FILTERS)[number];

export class KitchenQueryDto {
  @IsOptional()
  @IsIn(KITCHEN_STATUS_FILTERS, {
    message: 'El filtro de estado de cocina no es válido',
  })
  status?: KitchenStatusFilter;
}
