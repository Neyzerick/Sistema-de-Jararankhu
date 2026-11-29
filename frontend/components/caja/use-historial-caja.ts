import { useEffect, useState } from 'react';
import { consultarApi } from '@/lib/cliente-api';
import { obtenerMensajeError } from '@/lib/errores';
import type { FiltroTurnoCaja } from './tipos-turno';

const fechaBolivia = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/La_Paz',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function obtenerFechaBolivia(instante: number): string {
  return Number.isFinite(instante) ? fechaBolivia.format(instante) : '';
}

const sinRegistros: never[] = [];

export function useHistorialCaja<Registro>({
  ruta, campo, activo, fecha, diaCajero, filtroTurno, turnoActual,
}: {
  ruta: string;
  campo: 'payments' | 'movements';
  activo: boolean;
  fecha: string;
  diaCajero: string | undefined;
  filtroTurno: FiltroTurnoCaja;
  turnoActual: object | null;
}) {
  const clave = JSON.stringify([fecha, diaCajero, filtroTurno]);
  const [resultado, establecerResultado] = useState<{
    clave: string;
    registros: Registro[];
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!activo || diaCajero === '') return;

    const controlador = new AbortController();
    const parametros = new URLSearchParams({ limit: '100' });
    if (fecha) parametros.set('date', fecha);
    if (filtroTurno !== 'TODOS') parametros.set('shiftType', filtroTurno);

    const cargar = async () => {
      try {
        const registros: Registro[] = [];
        const consultarDiaCompleto = Boolean(fecha || diaCajero);
        let total: number;
        do {
          parametros.set('offset', String(registros.length));
          const datos = await consultarApi<Record<typeof campo, Registro[]> & { total: number }>(
            `${ruta}?${parametros}`,
            { signal: controlador.signal },
          );
          if (controlador.signal.aborted || (diaCajero && diaCajero !== obtenerFechaBolivia(Date.now()))) return;
          const pagina = datos[campo];
          if (pagina.length === 0) break;
          registros.push(...pagina);
          total = datos.total;
        } while (consultarDiaCompleto && registros.length < total);

        establecerResultado({ clave, registros });
      } catch (errorCapturado) {
        if (!controlador.signal.aborted) {
          establecerResultado({ clave, registros: [], error: obtenerMensajeError(errorCapturado, 'No se pudo cargar el historial') });
        }
      }
    };

    void cargar();
    return () => controlador.abort();
  }, [activo, campo, clave, diaCajero, fecha, filtroTurno, ruta, turnoActual]);

  const actual = resultado?.clave === clave ? resultado : null;
  return { registros: actual?.registros ?? sinRegistros, cargando: !actual, error: actual?.error };
}
