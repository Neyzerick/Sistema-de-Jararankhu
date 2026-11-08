import { IsIn } from 'class-validator';

/**
 * Corrección operativa de un cobro registrado con el medio equivocado.
 * Los cobros mixtos no se incluyen porque requieren conservar dos importes.
 */
export class UpdatePaymentMethodDto {
  @IsIn(['EFECTIVO', 'QR'])
  method: 'EFECTIVO' | 'QR';
}
