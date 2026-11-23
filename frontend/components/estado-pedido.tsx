import { Check, CheckCheck, ChefHat, Clock3, X } from 'lucide-react';

export const ESTADO_PEDIDO = {
  PENDIENTE: { label: 'Pendiente', Icon: Clock3, tone: 'border-estado-pendiente/30 bg-estado-pendiente/15 text-estado-pendiente' },
  EN_PREPARACION: { label: 'En preparación', Icon: ChefHat, tone: 'border-estado-preparacion/30 bg-estado-preparacion/15 text-estado-preparacion' },
  LISTO: { label: 'Listo', Icon: Check, tone: 'border-estado-listo/35 bg-estado-listo/15 text-estado-listo' },
  ENTREGADO: { label: 'Entregado', Icon: CheckCheck, tone: 'border-estado-entregado/45 text-estado-entregado' },
  CANCELADO: { label: 'Cancelado', Icon: X, tone: 'border-estado-cancelado/30 bg-estado-cancelado/15 text-estado-cancelado' },
};

export function estiloEstadoPedido(status: string) {
  return Object.hasOwn(ESTADO_PEDIDO, status)
    ? ESTADO_PEDIDO[status as keyof typeof ESTADO_PEDIDO]
    : undefined;
}

export function EstadoPedido({ status, label, iconOnly = false, className = '' }: {
  status: string;
  label?: string;
  iconOnly?: boolean;
  className?: string;
}) {
  const state = estiloEstadoPedido(status);
  const Icon = state?.Icon;
  const text = label ?? state?.label ?? status;

  return (
    <span className={`inline-flex items-center gap-1 border ${state?.tone ?? 'border-white/10 text-slate-300'} ${className}`}
      title={iconOnly ? text : undefined}>
      {Icon && <Icon aria-hidden="true" className={iconOnly ? 'h-4 w-4 shrink-0' : 'h-3 w-3 shrink-0'} />}
      <span className={iconOnly ? 'sr-only' : undefined}>{text}</span>
    </span>
  );
}
