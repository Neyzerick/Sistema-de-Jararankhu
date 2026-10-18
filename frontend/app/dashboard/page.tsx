'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, ChefHat, Clock3, Users, Wallet } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';

type ModuleCardProps = {
  icon: React.ReactNode;
  title: string;
  description: string;
  color: string;
  footer: React.ReactNode;
  available?: boolean;
};

function ModuleCard({ icon, title, description, color, footer, available = false }: ModuleCardProps) {
  return (
    <article className="jar-enter group flex flex-col rounded-3xl border border-white/8 bg-[#111a2e]/90 p-5 shadow-[0_20px_50px_rgba(0,0,0,.35)] transition duration-300 hover:-translate-y-1 hover:border-white/15 sm:min-h-[14.75rem]">
      <div className={`mb-5 flex h-12 w-12 items-center justify-center rounded-2xl ${color}`}>{icon}</div>
      <h2 className="text-base font-extrabold text-white">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-400">{description}</p>
      <div className="mt-auto border-t border-white/8 pt-4">
        {available ? footer : <span className="text-xs font-semibold text-slate-500">{footer}</span>}
      </div>
    </article>
  );
}

export default function DashboardPage() {
  const { user, hasRole } = useAuth();
  if (!user) return null;

  return (
    <div className="space-y-7">
      <section className="jar-enter relative overflow-hidden rounded-3xl border border-white/8 bg-[#111a2e]/90 px-5 py-6 text-white shadow-[0_20px_50px_rgba(0,0,0,.35)] sm:px-8 sm:py-7">
        <div aria-hidden="true" className="absolute -right-20 -top-20 h-52 w-52 rounded-full bg-[#C659A2]/35 blur-2xl" />
        <div aria-hidden="true" className="absolute bottom-0 right-24 h-1 w-44 bg-gradient-to-r from-[#FDD263] via-[#FA924B] to-[#F86A7B]" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-bold text-[#FDD263]">Panel principal</p>
            <h1 className="mt-1 bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-2xl font-extrabold tracking-[-.04em] text-transparent sm:text-3xl">
              Hola, @{user.username}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Bienvenida/o al espacio de trabajo de Jararankhu Anticafé.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {user.roles.map((role) => (
              <span key={role} className="rounded-full border border-[#FDD263]/40 bg-white/10 px-3 py-1.5 text-xs font-bold text-[#FDD263]">
                {role}
              </span>
            ))}
          </div>
        </div>
      </section>
      <section>
        <div className="mb-4 flex items-center gap-3">
          <span className="h-7 w-1 rounded-full bg-gradient-to-b from-[#C659A2] to-[#FA924B]" />
          <div>
            <h2 className="font-extrabold text-white">Tus módulos</h2>
            <p className="text-xs text-slate-400">Herramientas disponibles según tu rol</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {hasRole('ADMINISTRADOR') && (
            <ModuleCard
              icon={<Users className="h-5 w-5 text-[#c4b5fd]" />}
              title="Gestión de Usuarios"
              description="Registra trabajadores, activa cuentas y asigna roles."
              color="bg-[#8b5cf6]/20 border border-[#8b5cf6]/30"
              available
              footer={
                <Link href="/dashboard/users" className="inline-flex items-center gap-1 text-xs font-extrabold text-[#c4b5fd] transition group-hover:gap-2">
                  Administrar usuarios
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
          )}
          {(hasRole('CAJERO') || hasRole('ADMINISTRADOR')) && (
            <ModuleCard
              icon={<Wallet className="h-5 w-5 text-[#fcd34d]" />}
              title="Caja y Pagos"
              description="Apertura y cierre de turnos, cobros y movimientos."
              color="bg-[#fbbf24]/20 border border-[#fbbf24]/30"
              available
              footer={
                <Link href="/dashboard/cash" className="inline-flex items-center gap-1 text-xs font-extrabold text-[#fcd34d] transition group-hover:gap-2">
                  Ir a caja
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
          )}
          {(hasRole('MESERO') || hasRole('CAJERO') || hasRole('ADMINISTRADOR')) && (
            <ModuleCard
              icon={<Clock3 className="h-5 w-5 text-[#7dd3fc]" />}
              title="Estadías y Mesas"
              description="Control de tiempo en vivo, mesas y estadías de clientes."
              color="bg-[#38bdf8]/20 border border-[#38bdf8]/30"
              available
              footer={
                <Link href="/dashboard/stays" className="inline-flex items-center gap-1 text-xs font-extrabold text-[#7dd3fc] transition group-hover:gap-2">
                  Control de tiempo
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
          )}
          {(hasRole('COCINERO') || hasRole('ADMINISTRADOR')) && (
            <ModuleCard
              icon={<ChefHat className="h-5 w-5 text-[#fda4af]" />}
              title="Cocina"
              description="Comandas en curso, preparación de pedidos y bebidas."
              color="bg-[#fb7185]/20 border border-[#fb7185]/30"
              footer="Próximamente"
            />
          )}
        </div>
      </section>
      <section className="jar-enter-delay rounded-2xl border border-white/8 bg-[#111a2e]/90 p-5">
        <h2 className="text-sm font-extrabold text-[#FDD263]">Estado del sistema</h2>
        <p className="mt-1 text-sm leading-6 text-slate-400">
          Autenticación, roles, estadías y caja están activos. Cocina, gastos e inventario se habilitarán en fases siguientes.
        </p>
      </section>
    </div>
  );
}
