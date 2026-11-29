import { CalendarDays } from 'lucide-react';
import type { FiltroTurnoCaja } from './tipos-turno';

export const nombresTurnoCaja = { MANANA: 'Mañana', TARDE: 'Tarde' } as const;

export interface PropiedadesFiltrosHistorialCaja {
  esAdministrador: boolean;
  hoyBolivia: string;
  fecha: string;
  establecerFecha: (valor: string) => void;
  filtroTurno: FiltroTurnoCaja;
  establecerFiltroTurno: (valor: FiltroTurnoCaja) => void;
}

export function FiltrosHistorialCaja({
  esAdministrador, hoyBolivia, fecha, establecerFecha, filtroTurno, establecerFiltroTurno,
}: PropiedadesFiltrosHistorialCaja) {
  const estiloCampo = 'rounded-lg border border-white/10 bg-[#09101c] px-2 py-1.5 text-xs text-white outline-none focus:border-[#7c5cff]';
  const estiloBoton = 'rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-300 transition hover:bg-white/5 hover:text-white';

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-white/8 bg-[#0b1220]/35 px-5 py-3">
      {esAdministrador ? (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
            Fecha
            <input type="date" value={fecha} onChange={(evento) => establecerFecha(evento.target.value)} className={estiloCampo} />
          </label>
          <button type="button" className={estiloBoton} onClick={() => establecerFecha(hoyBolivia)}>Hoy</button>
        </div>
      ) : (
        <span className="flex items-center gap-1.5 rounded-lg border border-sky-400/25 bg-sky-400/10 px-2.5 py-1 text-[11px] font-bold text-sky-300">
          <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" /> Hoy en Bolivia
        </span>
      )}
      <label className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
        Turno
        <select value={filtroTurno} onChange={(evento) => establecerFiltroTurno(evento.target.value as FiltroTurnoCaja)} className={estiloCampo}>
          <option value="TODOS">{esAdministrador && !fecha ? 'Todos los turnos' : 'Todo el día'}</option>
          <option value="MANANA">{nombresTurnoCaja.MANANA}</option>
          <option value="TARDE">{nombresTurnoCaja.TARDE}</option>
        </select>
      </label>
      {esAdministrador && (fecha || filtroTurno !== 'TODOS') && (
        <button
          type="button"
          onClick={() => { establecerFecha(''); establecerFiltroTurno('TODOS'); }}
          className={estiloBoton}
        >
          Limpiar filtros
        </button>
      )}
    </div>
  );
}
