import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface PropiedadesModalUsuario {
  idTitulo: string;
  variante?: 'compacto' | 'credencial';
  children: ReactNode;
}

export function ModalUsuario({ idTitulo, variante, children: contenido }: PropiedadesModalUsuario) {
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = anterior; };
  }, []);

  const fondo = variante === 'credencial' ? 'z-[110] bg-[#0b1220]/80 backdrop-blur-md' : 'z-[100] bg-[#0b1220]/70 backdrop-blur-sm';
  const panel = variante === 'compacto' ? 'max-w-sm border-white/10' : variante === 'credencial' ? 'max-w-md border-[#34d399]/30' : 'max-w-md border-white/10';
  return createPortal(
    <div className={`fixed inset-0 flex flex-col items-center overflow-y-auto p-3 sm:p-8 ${fondo}`} role="dialog" aria-modal="true" aria-labelledby={idTitulo}>
      <div className={`jar-fade-scale my-auto w-full space-y-5 rounded-3xl border bg-[#121a2e] p-4 text-slate-100 shadow-2xl sm:p-8 ${panel}`}>
        {contenido}
      </div>
    </div>, document.body,
  );
}
