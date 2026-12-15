import { Check } from 'lucide-react';
import { ROLES } from '@/components/etiqueta-rol';

export function SelectorRoles({ seleccion, alCambiar }: {
  seleccion: string[];
  alCambiar: (roles: string[]) => void;
}) {
  return (
    <div className="grid gap-2 min-[390px]:grid-cols-2">
      {ROLES.map(({ id, etiqueta, Icono, tono }) => {
        const activo = seleccion.includes(id);
        return (
          <button type="button" key={id} aria-pressed={activo}
            onClick={() => alCambiar(activo ? seleccion.filter(rol => rol !== id) : [...seleccion, id])}
            className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-current focus-visible:outline-offset-2 sm:px-3 sm:py-2.5 ${activo ? tono : 'border-white/10 bg-[#0b1220] text-slate-300 hover:bg-white/5'}`}>
            <Icono className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{etiqueta}</span>
            {activo && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
