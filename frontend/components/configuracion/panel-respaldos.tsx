'use client';

import { useEffect, useState } from 'react';
import { DatabaseBackup, LoaderCircle } from 'lucide-react';
import { consultarApi, ErrorApi } from '@/lib/cliente-api';
import { obtenerMensajeError } from '@/lib/errores';

interface EstadoRespaldos {
  directory: string;
  running: boolean;
  lastError: string | null;
  latest: { filename: string; bytes: number; createdAt: string } | null;
}

const rutaRespaldos = '/settings/backups';
const fechaBolivia = new Intl.DateTimeFormat('es-BO', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/La_Paz',
});
const numero = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 1 });

function formatearTamano(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${numero.format(bytes / 1024)} KB`;
  return `${numero.format(bytes / 1024 ** 2)} MB`;
}

export function PanelRespaldos() {
  const [estado, establecerEstado] = useState<EstadoRespaldos | null>(null);
  const [enviando, establecerEnviando] = useState(false);
  const [consulta, establecerConsulta] = useState(0);
  const [errorConsulta, establecerErrorConsulta] = useState<string | null>(null);
  const [errorAccion, establecerErrorAccion] = useState<string | null>(null);

  useEffect(() => {
    const controlador = new AbortController();
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    async function consultarEstado() {
      try {
        const datos = await consultarApi<EstadoRespaldos>(rutaRespaldos, { signal: controlador.signal, cache: 'no-store' });
        if (controlador.signal.aborted) return;
        establecerEstado(datos);
        establecerErrorConsulta(null);
        if (datos.running) temporizador = setTimeout(consultarEstado, 1500);
      } catch (error) {
        if (!controlador.signal.aborted) establecerErrorConsulta(obtenerMensajeError(error, 'No se pudo consultar el respaldo.'));
      }
    }
    void consultarEstado();
    return () => {
      controlador.abort();
      clearTimeout(temporizador);
    };
  }, [consulta]);

  const crearRespaldo = async () => {
    establecerEnviando(true);
    establecerErrorAccion(null);
    try {
      await consultarApi(rutaRespaldos, { method: 'POST' });
      establecerEstado((anterior) => anterior && { ...anterior, running: true, lastError: null });
    } catch (error) {
      if (!(error instanceof ErrorApi && error.status === 409)) {
        establecerErrorAccion(obtenerMensajeError(error, 'No se pudo iniciar el respaldo.'));
      }
    } finally {
      establecerConsulta((anterior) => anterior + 1);
      establecerEnviando(false);
    }
  };

  const creando = enviando || estado?.running;
  const ultimo = estado?.latest;

  return (
    <section className="rounded-2xl border border-white/10 bg-[#111a2e] p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-black text-white">Respaldos de la base de datos</h2>
          <p className="mt-1 text-sm text-slate-300">La copia se guarda en la computadora donde funciona Jararankhu.</p>
        </div>
        <button type="button" onClick={crearRespaldo} disabled={!estado || creando || Boolean(errorConsulta)}
          className="flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">
          {creando ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <DatabaseBackup className="h-4 w-4" aria-hidden="true" />}
          Crear respaldo ahora
        </button>
      </div>

      <div className="mt-5 space-y-3 border-t border-white/10 pt-4 text-sm">
        <p role="status" className="text-slate-300">
          {creando ? 'Creando respaldo…' : ultimo ? `Último respaldo: ${fechaBolivia.format(new Date(ultimo.createdAt))} · ${formatearTamano(ultimo.bytes)}`
            : estado ? 'Aún no hay respaldos guardados.' : errorConsulta ? '' : 'Consultando respaldos…'}
        </p>
        {(errorAccion || errorConsulta || estado?.lastError) && (
          <p role="alert" className="text-rose-300">{errorAccion || errorConsulta || estado?.lastError}</p>
        )}
        {errorConsulta && (
          <button type="button" onClick={() => establecerConsulta((anterior) => anterior + 1)}
            className="rounded-xl border border-white/15 px-3 py-2 font-bold text-slate-100 hover:bg-white/10">
            Volver a consultar
          </button>
        )}
        {estado && (
          <dl className="grid gap-3 text-slate-300">
            <div><dt className="font-bold">Carpeta</dt><dd className="break-all">{estado.directory}</dd></div>
            {ultimo && <div><dt className="font-bold">Archivo</dt><dd className="break-all">{ultimo.filename}</dd></div>}
          </dl>
        )}
      </div>
    </section>
  );
}
