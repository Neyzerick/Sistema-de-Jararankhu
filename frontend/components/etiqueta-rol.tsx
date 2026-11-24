import { ChefHat, HandPlatter, Shield, Wallet } from 'lucide-react';

export const ROLES = [
  { id: 'ADMINISTRADOR', etiqueta: 'Administrador', Icono: Shield, tono: 'border-rol-administrador/30 bg-rol-administrador/15 text-rol-administrador' },
  { id: 'CAJERO', etiqueta: 'Cajero', Icono: Wallet, tono: 'border-rol-cajero/30 bg-rol-cajero/15 text-rol-cajero' },
  { id: 'MESERO', etiqueta: 'Mesero', Icono: HandPlatter, tono: 'border-rol-mesero/30 bg-rol-mesero/15 text-rol-mesero' },
  { id: 'COCINERO', etiqueta: 'Cocinero', Icono: ChefHat, tono: 'border-rol-cocinero/30 bg-rol-cocinero/15 text-rol-cocinero' },
];

export function EtiquetaRol({ rol, claseCss = '' }: { rol: string; claseCss?: string }) {
  const metadatos = ROLES.find(({ id }) => id === rol);
  const IconoComponente = metadatos?.Icono;

  return (
    <span className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${metadatos?.tono ?? 'border-white/10 text-slate-300'} ${claseCss}`}>
      {IconoComponente && <IconoComponente aria-hidden="true" className="h-3 w-3 shrink-0" />}
      {metadatos?.etiqueta ?? rol}
    </span>
  );
}
