import Image from 'next/image';
import { FormularioIngreso } from '@/components/acceso/formulario-ingreso';
import logo from '../../public/img/logo-jararankhu-transparente.png';

export default function PaginaIngreso() {
  return (
    <main className="relative grid min-h-screen w-full overflow-hidden bg-[#0d1528] lg:grid-cols-[1fr_1fr]">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#7c5cff]/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-[#C659A2]/15 blur-3xl" />

      <section className="relative hidden min-h-screen items-center justify-center px-12 py-12 lg:flex xl:px-20">
        <Image src={logo} alt="Jararankhu Anticafé" priority className="h-auto w-full max-w-[35rem] drop-shadow-[0_18px_28px_rgba(0,0,0,.5)]" />
      </section>

      <FormularioIngreso />
    </main>
  );
}
