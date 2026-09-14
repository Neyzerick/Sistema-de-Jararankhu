'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';

type ModuleCardProps = { icon: string; title: string; description: string; color: string; footer: React.ReactNode; available?: boolean };

function ModuleCard({ icon, title, description, color, footer, available = false }: ModuleCardProps) {
  return <article className="jar-enter group flex min-h-[14.75rem] flex-col rounded-3xl border border-white bg-white p-5 shadow-[0_12px_28px_rgba(138,69,89,.10)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_35px_rgba(138,69,89,.16)]"><div className={`mb-5 flex h-12 w-12 items-center justify-center rounded-2xl text-2xl shadow-sm ${color}`}>{icon}</div><h2 className="text-base font-extrabold text-[#1C2627]">{title}</h2><p className="mt-2 text-sm leading-6 text-slate-500">{description}</p><div className="mt-auto border-t border-[#E388BB]/20 pt-4">{available ? footer : <span className="text-xs font-semibold text-[#8A4559]">{footer}</span>}</div></article>;
}

export default function DashboardPage() {
  const { user, hasRole } = useAuth();
  if (!user) return null;

  return <div className="space-y-7">
    <section className="jar-enter relative overflow-hidden rounded-3xl bg-[#1C2627] px-6 py-7 text-white shadow-[0_15px_35px_rgba(28,38,39,.2)] sm:px-8">
      <div aria-hidden="true" className="absolute -right-20 -top-20 h-52 w-52 rounded-full bg-[#C659A2]/35 blur-2xl" />
      <div aria-hidden="true" className="absolute bottom-0 right-24 h-1 w-44 bg-gradient-to-r from-[#FDD263] via-[#FA924B] to-[#F86A7B]" />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-bold text-[#FDD263]">Panel principal</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-[-.04em]">
            ¡Hola, {user.firstName}!
            <span className="inline-block jar-float">🦎</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/70">Bienvenida/o al espacio de trabajo de Jararankhu Anticafé.</p>
        </div><div className="flex flex-wrap gap-2">{user.roles.map((role) => <span key={role} className="rounded-full border border-[#FDD263]/40 bg-white/10 px-3 py-1.5 text-xs font-bold text-[#FDD263]">{role}</span>)}
        </div>
      </div>
    </section>
    <section>
      <div className="mb-4 flex items-center gap-3">
        <span className="h-7 w-1 rounded-full bg-gradient-to-b from-[#C659A2] to-[#FA924B]" /><div>
          <h2 className="font-extrabold text-[#1C2627]">Tus módulos</h2>
          <p className="text-xs text-[#8A4559]">Herramientas disponibles según tu rol</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {hasRole('ADMINISTRADOR') && <ModuleCard icon="👥" title="Gestión de Usuarios" description="Registra trabajadores, activa cuentas y asigna roles." color="bg-[#E388BB]/35" available footer={<Link href="/dashboard/users" className="inline-flex items-center gap-1 text-xs font-extrabold text-[#AB3488] transition group-hover:gap-2">Administrar usuarios <span>→</span></Link>} />}
        {(hasRole('CAJERO') || hasRole('ADMINISTRADOR')) && <ModuleCard icon="💵" title="Caja y Pagos" description="Apertura y cierre de turnos, cobros y movimientos." color="bg-[#FDD263]/45" footer="Próximamente" />}
        {(hasRole('MESERO') || hasRole('CAJERO') || hasRole('ADMINISTRADOR')) && <ModuleCard icon="⏱️" title="Estadías y Mesas" description="Control de tiempo en vivo, mesas y estadías de clientes." color="bg-[#0387C0]/15" available footer={<Link href="/dashboard/stays" className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0387C0] transition group-hover:gap-2">Control de tiempo <span>→</span></Link>} />}
        {(hasRole('COCINERO') || hasRole('ADMINISTRADOR')) && <ModuleCard icon="🍳" title="Cocina" description="Comandas en curso, preparación de pedidos y bebidas." color="bg-[#FA924B]/25" footer="Próximamente" />}
      </div></section>
    <section className="jar-enter-delay rounded-2xl border border-[#FDD263] bg-[#fff8e8] p-5"><h2 className="flex items-center gap-2 text-sm font-extrabold text-[#8A4559]"><span>✨</span> Estado del sistema</h2><p className="mt-1 text-sm leading-6 text-[#8A4559]">Autenticación, roles y gestión de usuarios se encuentran activos. Los demás módulos irán habilitándose por fases.</p></section>
  </div>;
}
