import { Check, CheckCheck, ChefHat, Clock3, X } from 'lucide-react';

export const ESTADO_PEDIDO = {
  PENDIENTE: { etiqueta: 'Pendiente', Icono: Clock3, tono: 'border-estado-pendiente/30 bg-estado-pendiente/15 text-estado-pendiente' },
  EN_PREPARACION: { etiqueta: 'En preparación', Icono: ChefHat, tono: 'border-estado-preparacion/30 bg-estado-preparacion/15 text-estado-preparacion' },
  LISTO: { etiqueta: 'Listo', Icono: Check, tono: 'border-estado-listo/35 bg-estado-listo/15 text-estado-listo' },
  ENTREGADO: { etiqueta: 'Entregado', Icono: CheckCheck, tono: 'border-estado-entregado/45 text-estado-entregado' },
  CANCELADO: { etiqueta: 'Cancelado', Icono: X, tono: 'border-estado-cancelado/30 bg-estado-cancelado/15 text-estado-cancelado' },
};

export function estiloEstadoPedido(estado: string) {
  return Object.hasOwn(ESTADO_PEDIDO, estado)
    ? ESTADO_PEDIDO[estado as keyof typeof ESTADO_PEDIDO]
    : undefined;
}

export function EstadoPedido({ estado, etiqueta, soloIcono = false, claseCss = '' }: {
  estado: string;
  etiqueta?: string;
  soloIcono?: boolean;
  claseCss?: string;
}) {
  const estadoLocal = estiloEstadoPedido(estado);
  const IconoComponente = estadoLocal?.Icono;
  const texto = etiqueta ?? estadoLocal?.etiqueta ?? estado;

  return (
    <span className={`inline-flex items-center gap-1 border ${estadoLocal?.tono ?? 'border-white/10 text-slate-300'} ${claseCss}`}
      title={soloIcono ? texto : undefined}>
      {IconoComponente && <IconoComponente aria-hidden="true" className={soloIcono ? 'h-4 w-4 shrink-0' : 'h-3 w-3 shrink-0'} />}
      <span className={soloIcono ? 'sr-only' : undefined}>{texto}</span>
    </span>
  );
}
