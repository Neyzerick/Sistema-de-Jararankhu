'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * La página de Estadías ahora está unificada dentro del módulo de Caja.
 * Este componente simplemente redirige al cajero a /dashboard/cash.
 */
export default function StaysRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/dashboard/cash');
  }, [router]);

  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="text-center space-y-3">
        <span className="mx-auto block h-8 w-8 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
        <p className="text-xs font-bold text-slate-400">
          Redirigiendo a Estadías y Caja...
        </p>
      </div>
    </div>
  );
}
