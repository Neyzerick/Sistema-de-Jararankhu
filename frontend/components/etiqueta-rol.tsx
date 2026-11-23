import { ChefHat, HandPlatter, Shield, Wallet } from 'lucide-react';

export const ROLES = [
  { id: 'ADMINISTRADOR', label: 'Administrador', Icon: Shield, tone: 'border-rol-administrador/30 bg-rol-administrador/15 text-rol-administrador' },
  { id: 'CAJERO', label: 'Cajero', Icon: Wallet, tone: 'border-rol-cajero/30 bg-rol-cajero/15 text-rol-cajero' },
  { id: 'MESERO', label: 'Mesero', Icon: HandPlatter, tone: 'border-rol-mesero/30 bg-rol-mesero/15 text-rol-mesero' },
  { id: 'COCINERO', label: 'Cocinero', Icon: ChefHat, tone: 'border-rol-cocinero/30 bg-rol-cocinero/15 text-rol-cocinero' },
];

export function EtiquetaRol({ role, className = '' }: { role: string; className?: string }) {
  const meta = ROLES.find(({ id }) => id === role);
  const Icon = meta?.Icon;

  return (
    <span className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${meta?.tone ?? 'border-white/10 text-slate-300'} ${className}`}>
      {Icon && <Icon aria-hidden="true" className="h-3 w-3 shrink-0" />}
      {meta?.label ?? role}
    </span>
  );
}
