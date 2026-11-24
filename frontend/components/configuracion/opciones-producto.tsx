import type { LucideIcon } from 'lucide-react';
import { ESTILOS_SECCION_MENU } from '@/components/etiqueta-seccion-menu';
import { DESTINOS, SECCIONES_MENU, seccionesMenu, type Destino, type ProductoMenu } from '@/lib/catalogo';
import { ESTILO_DESTINO } from './estilo-secciones';
import { estiloBotonCatalogo } from './presentacion-producto';

type SeccionesProducto = Pick<ProductoMenu, 'isComplimentary' | 'isAdditional' | 'isYapa'>;
type IndicadorSeccion = keyof SeccionesProducto;

function OpcionProducto({ etiqueta, estilo, activo, deshabilitado, alSeleccionar }: {
  etiqueta: string;
  estilo: { Icono: LucideIcon; tono: string; tonoCatalogo?: string; atenuado: string };
  activo: boolean;
  deshabilitado?: boolean;
  alSeleccionar?: () => void;
}) {
  const { Icono: IconoComponente, tono, tonoCatalogo, atenuado } = estilo;
  const tonoSeleccionado = tonoCatalogo ?? tono;
  const contenido = <IconoComponente aria-hidden="true" className="size-4" />;

  if (!alSeleccionar) {
    return activo && (
      <span title={etiqueta} role="img" aria-label={etiqueta} className={`${estiloBotonCatalogo} ${tonoSeleccionado}`}>
        {contenido}
      </span>
    );
  }

  return (
    <button type="button" title={etiqueta} aria-label={etiqueta} aria-pressed={activo}
      disabled={deshabilitado} onClick={alSeleccionar}
      className={`${estiloBotonCatalogo} transition hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-wait ${activo ? tonoSeleccionado : atenuado}`}>
      {contenido}
    </button>
  );
}

export function TiposProducto({ secciones, alAlternar, deshabilitado }: {
  secciones: SeccionesProducto;
  alAlternar?: (indicador: IndicadorSeccion, activo: boolean) => void;
  deshabilitado?: boolean;
}) {
  return (
    <div role="group" aria-label="Tipo" className="flex w-max items-center justify-center gap-1">
      {seccionesMenu.map((seccion) => {
        const { indicador, etiqueta } = SECCIONES_MENU[seccion];
        return (
          <OpcionProducto key={seccion} etiqueta={etiqueta} estilo={ESTILOS_SECCION_MENU[seccion]} activo={secciones[indicador]}
            deshabilitado={deshabilitado} alSeleccionar={alAlternar && (() => alAlternar(indicador, !secciones[indicador]))} />
        );
      })}
    </div>
  );
}

export function DestinoProducto({ destino, alCambiar, deshabilitado }: {
  destino: Destino;
  alCambiar?: (valor: Destino) => void;
  deshabilitado?: boolean;
}) {
  return (
    <div role="group" aria-label="Destino" className="flex w-max items-center justify-center gap-1">
      {(Object.keys(DESTINOS) as Destino[]).map((valor) => (
        <OpcionProducto key={valor} etiqueta={DESTINOS[valor]} estilo={ESTILO_DESTINO[valor]}
          activo={destino === valor} deshabilitado={deshabilitado}
          alSeleccionar={alCambiar && (() => alCambiar(valor))} />
      ))}
    </div>
  );
}
