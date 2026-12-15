import { Copy, CheckCheck, KeyRound, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CredencialTemporal } from './tipos-usuario';
import { ModalUsuario } from './modal-usuario';

export function ModalClaveTemporal({ datos, cerrar }: { datos: CredencialTemporal; cerrar: () => void }) {
  const [copiado, establecerCopiado] = useState(false);
  const [fallo, establecerFallo] = useState(false);
  useEffect(() => {
    if (!copiado) return;
    const temporizador = setTimeout(() => establecerCopiado(false), 2500);
    return () => clearTimeout(temporizador);
  }, [copiado]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(datos.claveTemporal);
      establecerCopiado(true);
      establecerFallo(false);
    } catch {
      establecerFallo(true);
    }
  }

  return (
    <ModalUsuario idTitulo="temp-pwd-title" variante="credencial">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#058148]/25 text-[#6ee7b7]">
          <KeyRound className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 id="temp-pwd-title" className="text-lg font-extrabold text-white">
            {datos.titulo}
          </h3>
          <p className="mt-1 text-xs text-slate-300">
            {datos.descripcion}
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0b1220] p-4 text-xs">
        <div className="flex justify-between items-center text-slate-400">
          <span>Empleado:</span>
          <span className="font-bold text-white">{datos.nombreCompleto}</span>
        </div>
        <div className="flex justify-between items-center text-slate-400">
          <span>Usuario:</span>
          <span className="font-mono font-bold text-purple-300">@{datos.nombreUsuario}</span>
        </div>
        <div className="border-t border-white/10 pt-3">
          <span className="block text-[11px] font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
            Contraseña Temporal:
          </span>
          <div className="flex items-center gap-2">
            <div className="flex-1 rounded-xl border border-[#34d399]/40 bg-[#058148]/10 px-3.5 py-2.5 font-mono text-base font-extrabold tracking-wider text-[#6ee7b7]">
              {datos.claveTemporal}
            </div>
            <button
              type="button"
              onClick={copiar}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                copiado
                  ? 'border-[#34d399] bg-[#34d399]/20 text-[#6ee7b7]'
                  : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              {copiado ? <CheckCheck className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiado ? '¡Copiado!' : 'Copiar'}
            </button>
          </div>
        </div>
      </div>
      {fallo && <p role="alert" className="text-sm text-amber-300">Selecciona la contraseña y cópiala manualmente.</p>}
      <p className="flex gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 p-2.5 text-xs text-amber-300">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Esta contraseña solo se muestra en esta pantalla. Cópiala y entrégala al empleado. El sistema le pedirá cambiarla al ingresar.</span>
      </p>

      <div className="flex justify-end border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={cerrar}
          className="rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-5 py-2.5 text-sm font-bold text-white hover:brightness-110"
        >
          Entendido, ya la copié
        </button>
      </div>
    </ModalUsuario>
  );
}
