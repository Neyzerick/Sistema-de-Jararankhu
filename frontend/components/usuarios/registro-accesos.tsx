import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { consultarApi } from '@/lib/cliente-api';
import { obtenerMensajeError } from '@/lib/errores';

type Acceso = {
  id: string;
  username: string | null;
  action: 'LOGIN' | 'LOGOUT';
  clientIp: string | null;
  browser: string | null;
  createdAt: string;
};

type PaginaAccesos = { entries: Acceso[]; nextCursor: string | null };
type Consulta = { cursores: (string | null)[] };
type Resultado = { consulta: Consulta; pagina: PaginaAccesos } | { consulta: Consulta; error: string };

const fechaBolivia = new Intl.DateTimeFormat('es-BO', {
  timeZone: 'America/La_Paz', day: '2-digit', month: '2-digit', year: 'numeric',
});
const horaBolivia = new Intl.DateTimeFormat('es-BO', {
  timeZone: 'America/La_Paz',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

// Los navegadores basados en Chromium también incluyen identificadores de Chrome y Safari.
const navegadores: [RegExp, string][] = [
  [/\b(?:Edg|EdgA|EdgiOS|Edge)\//i, 'Edge'],
  [/\b(?:OPR|OPiOS|Opera)\//i, 'Opera'],
  [/\bSamsungBrowser\//i, 'Samsung Internet'],
  [/\b(?:Firefox|FxiOS)\//i, 'Firefox'],
  [/\b(?:Chrome|CriOS)\//i, 'Chrome'],
  [/\bChromium\//i, 'Chromium'],
  [/\bVersion\/[^\s]+.*\bSafari\//i, 'Safari'],
];

const sistemas: [RegExp, string][] = [
  [/\bAndroid\b/i, 'Android'],
  [/\b(?:iPhone|iPad|iPod)\b/i, 'iOS'],
  [/\bWindows\b/i, 'Windows'],
  [/\bCrOS\b/i, 'ChromeOS'],
  [/\bMacintosh\b/i, 'macOS'],
  [/\bLinux\b/i, 'Linux'],
];

function describirNavegador(userAgent: string) {
  const navegador = navegadores.find(([patron]) => patron.test(userAgent))?.[1] ?? 'Navegador sin identificar';
  const sistema = sistemas.find(([patron]) => patron.test(userAgent))?.[1];
  return sistema ? `${navegador} · ${sistema}` : navegador;
}

const columnas = 'lg:grid lg:grid-cols-[minmax(0,1fr)_6.5rem_8rem_minmax(8.5rem,1fr)_minmax(0,1.25fr)] lg:gap-4';
const claseBoton = 'inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/8 disabled:opacity-40';
const claseEtiqueta = 'text-xs font-medium text-slate-400 lg:sr-only';

function DireccionIPv4({ ip }: { ip: string | null }) {
  if (!ip) return 'Sin registro';

  const ipv4 = ip === '::1' ? '127.0.0.1' : ip.replace(/^::ffff:(?=\d+\.)/i, '');
  if (ipv4.includes(':')) return 'IPv4 no disponible';

  return (
    <>
      {ipv4 === '127.0.0.1' && <span className="block text-slate-100">Conexión local</span>}
      <code className="break-all text-xs text-slate-400">{ipv4}</code>
    </>
  );
}

export function RegistroAccesos() {
  const [consulta, establecerConsulta] = useState<Consulta>({ cursores: [null] });
  const [resultado, establecerResultado] = useState<Resultado>();

  useEffect(() => {
    const peticion = new AbortController();
    const cursor = consulta.cursores.at(-1);
    const ruta = cursor ? `/users/access-logs?cursor=${encodeURIComponent(cursor)}` : '/users/access-logs';

    consultarApi<PaginaAccesos>(ruta, { signal: peticion.signal, cache: 'no-store' })
      .then(pagina => {
        if (!peticion.signal.aborted) establecerResultado({ consulta, pagina });
      })
      .catch(error => {
        if (!peticion.signal.aborted) {
          establecerResultado({ consulta, error: obtenerMensajeError(error, 'No se pudo cargar el registro de accesos.') });
        }
      });

    return () => peticion.abort();
  }, [consulta]);

  const actual = resultado?.consulta === consulta ? resultado : undefined;
  const pagina = actual && 'pagina' in actual ? actual.pagina : undefined;
  const refrescar = () => establecerConsulta({ cursores: [null] });

  return (
    <section aria-labelledby="registro-accesos-titulo" className="jar-enter-delay overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/8 px-4 py-4 sm:px-5">
        <div>
          <h2 id="registro-accesos-titulo" className="text-lg font-bold text-white">Registro de accesos</h2>
          <p className="mt-1 text-sm text-slate-400">Más recientes primero. Fecha y hora de Bolivia.</p>
        </div>
        <button type="button" className={claseBoton} onClick={refrescar} disabled={!actual}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Actualizar
        </button>
      </header>

      {!actual && <p role="status" className="p-8 text-center text-sm text-slate-400">Cargando accesos…</p>}
      {actual && 'error' in actual && <p role="alert" className="p-6 text-sm text-rose-200">{actual.error}</p>}
      {pagina && pagina.entries.length === 0 && <p className="p-8 text-center text-sm text-slate-400">No hay accesos registrados.</p>}

      {pagina && pagina.entries.length > 0 && (
        <>
          <div aria-hidden="true" className={`hidden border-b border-white/8 bg-white/[.03] px-5 py-3 text-xs font-semibold text-slate-400 ${columnas}`}>
            <span>Usuario</span><span>Evento</span><span>Fecha y hora</span><span>IPv4</span><span>Navegador</span>
          </div>
          <ul className="divide-y divide-white/8">
            {pagina.entries.map(acceso => (
              <li key={acceso.id} className="px-4 py-4 text-sm text-slate-300 sm:px-5">
                <dl className={`grid grid-cols-2 gap-3 ${columnas}`}>
                  <div className="min-w-0">
                    <dt className={claseEtiqueta}>Usuario</dt>
                    <dd className="mt-1 break-all font-semibold text-slate-100 lg:mt-0">{acceso.username ? `@${acceso.username}` : 'Sin registro'}</dd>
                  </div>
                  <div>
                    <dt className={claseEtiqueta}>Evento</dt>
                    <dd className="mt-1 lg:mt-0">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${acceso.action === 'LOGIN' ? 'bg-emerald-400/10 text-emerald-200' : 'bg-violet-400/15 text-violet-200'}`}>
                        {acceso.action === 'LOGIN' ? 'Ingreso' : 'Salida'}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className={claseEtiqueta}>Fecha y hora</dt>
                    <dd className="mt-1 tabular-nums lg:mt-0">
                      <time dateTime={acceso.createdAt}>
                        <span className="block text-slate-100">{fechaBolivia.format(new Date(acceso.createdAt))}</span>
                        <span className="block text-xs text-slate-400">{horaBolivia.format(new Date(acceso.createdAt))}</span>
                      </time>
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className={claseEtiqueta}>IPv4</dt>
                    <dd className="mt-1 lg:mt-0"><DireccionIPv4 ip={acceso.clientIp} /></dd>
                  </div>
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <dt className={claseEtiqueta}>Navegador</dt>
                    <dd className="mt-1 lg:mt-0">
                      {acceso.browser ? (
                        <details>
                          <summary className="cursor-pointer rounded text-slate-100 hover:text-violet-200">
                            {describirNavegador(acceso.browser)}
                          </summary>
                          <p className="mt-2 text-xs leading-relaxed text-slate-400 [overflow-wrap:anywhere]">{acceso.browser}</p>
                        </details>
                      ) : 'Sin registro'}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      {pagina && (consulta.cursores.length > 1 || pagina.nextCursor) && (
        <nav aria-label="Páginas del registro de accesos" className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 px-4 py-3 sm:px-5">
          <button type="button" className={claseBoton} disabled={consulta.cursores.length === 1}
            onClick={() => establecerConsulta({ cursores: consulta.cursores.slice(0, -1) })}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Anterior
          </button>
          <span className="text-sm text-slate-400">Página {consulta.cursores.length}</span>
          <button type="button" className={claseBoton} disabled={!pagina.nextCursor}
            onClick={() => establecerConsulta({ cursores: [...consulta.cursores, pagina.nextCursor] })}>
            Siguiente <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      )}
    </section>
  );
}
