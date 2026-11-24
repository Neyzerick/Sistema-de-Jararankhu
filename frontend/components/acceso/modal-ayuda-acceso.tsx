import { KeyRound, X } from 'lucide-react';

export function ModalAyudaAcceso({ alCerrar }: { alCerrar: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl space-y-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] text-white">
              <KeyRound className="h-5 w-5" />
            </span>
            <h3 className="font-extrabold text-base text-white">¿Olvidaste tu contraseña?</h3>
          </div>
          <button
            type="button"
            onClick={alCerrar}
            className="text-slate-400 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="text-xs leading-relaxed text-slate-300">
          Pana, no te preocupes: para restablecer tu contraseña, <strong>solicítalo directamente al Administrador del sistema</strong>.
        </p>
        <div className="rounded-xl border border-white/10 bg-[#0b1220] p-3 text-xs space-y-1.5 text-slate-400">
          <p className="font-semibold text-slate-200">El proceso es muy rápido:</p>
          <p>1. El administrador generará una contraseña temporal en su panel.</p>
          <p>2. Te entregará esa clave temporal.</p>
          <p>3. Al iniciar sesión, el sistema te pedirá cambiarla inmediatamente por la tuya.</p>
        </div>
        <button
          type="button"
          onClick={alCerrar}
          className="w-full rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] py-2.5 text-xs font-bold text-white hover:brightness-110"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}
