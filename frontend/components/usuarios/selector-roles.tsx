import { Check } from 'lucide-react';
import { ROLES } from '@/components/etiqueta-rol';

export function SelectorRoles({ seleccion, alCambiar, compacto = false }: {
  seleccion: string[];
  alCambiar: (roles: string[]) => void;
  compacto?: boolean;
}) {
  return (
    <div className={compacto ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
      {ROLES.map(rol => {
        const activo = seleccion.includes(rol.id);
        return (
          <button type="button" key={rol.id} aria-pressed={activo}
            onClick={() => alCambiar(activo ? seleccion.filter(id => id !== rol.id) : [...seleccion, rol.id])}
            className={`flex w-full items-center justify-between rounded-lg border text-left transition ${compacto ? 'p-2.5 text-xs font-semibold' : 'p-3 text-sm font-medium'} ${activo ? 'border-[#8b5cf6] bg-[#8b5cf6]/20 text-[#c4b5fd]' : 'border-white/10 bg-[#0b1220] text-slate-300 hover:bg-white/5'}`}>
            <span>{rol.etiqueta}</span>{activo && <Check className="h-4 w-4" />}
          </button>
        );
      })}
    </div>
  );
}
