import { Monitor, Smartphone } from 'lucide-react';
import { CuadriculaMenu, type PantallaMenu } from '@/components/pedidos/menu-productos';
import type { ProductoMenu, SeccionMenu } from '@/lib/catalogo';

const pantallas = [
  { id: 'movil', label: 'Celular', Icon: Smartphone },
  { id: 'escritorio', label: 'Computadora', Icon: Monitor },
] as const;

export function VistaPreviaMenu({ seccion, elementos, pantalla, alCambiarPantalla }: {
  seccion: SeccionMenu;
  elementos: ProductoMenu[];
  pantalla: PantallaMenu;
  alCambiarPantalla: (pantalla: PantallaMenu) => void;
}) {
  return (
    <section aria-label="Vista previa del mesero" className="min-w-0 rounded-2xl border border-white/10 bg-[#111a2e]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5">
        <h3 className="text-sm font-bold text-white">Vista previa del mesero</h3>
        <div role="group" aria-label="Pantalla de la vista previa" className="flex flex-wrap gap-1">
          {pantallas.map(({ id, label: etiqueta, Icon: IconoComponente }) => (
            <button key={id} type="button" aria-pressed={pantalla === id} onClick={() => alCambiarPantalla(id)}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold ${pantalla === id
                ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}>
              <IconoComponente aria-hidden="true" className="h-4 w-4" /> {etiqueta}
            </button>
          ))}
        </div>
      </header>
      <div className="max-h-[65vh] overflow-auto">
        <div className={`mx-auto bg-[#0f172a] ${pantalla === 'movil' ? 'w-full max-w-[374px]' : 'w-[539px]'}`}>
          <CuadriculaMenu seccion={seccion} elementos={elementos} vistaPrevia={pantalla} />
        </div>
      </div>
    </section>
  );
}
