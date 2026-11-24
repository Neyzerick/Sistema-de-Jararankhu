'use client';
import Image from 'next/image';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSesion } from '@/components/proveedor-sesion';
import { obtenerRutaInicial } from '@/lib/permisos-sesion';
import titulo from '../public/img/jararankhu-titulo.png';

export default function PaginaInicio() {
  const { usuario, cargando } = useSesion();
  const navegador = useRouter();

  useEffect(() => {
    if (!cargando) {
      if (usuario) {
        navegador.replace(obtenerRutaInicial(usuario));
      } else {
        navegador.replace('/login');
      }
    }
  }, [usuario, cargando, navegador]);
  return (
    <div className="relative grid min-h-screen w-full overflow-hidden place-items-center bg-[#0d1528] ">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#7c5cff]/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-[#C659A2]/15 blur-3xl" />

      <div className="text-center">
        <div className="animate-bounce mb-3">
          <Image src={titulo} alt="Jararankhu" priority className="mx-auto mb-6 h-auto w-full max-w-[16rem]" />
        </div>
        <p className="text-stone-200 font-semibold">Cargando Jararankhu Anticafé...</p>
      </div>
    </div>
  );
}
