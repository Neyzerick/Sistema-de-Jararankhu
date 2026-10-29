'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChefHat,
  Clock3,
  Compass,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';

interface DashboardModule {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  badgeColor: string;
  roleBadge: string;
  show: boolean;
}

export default function DashboardPage() {
  const { user, hasRole } = useAuth();

  if (!user) return null;

  // Módulos filtrados según los roles del usuario autenticado
  const modules: DashboardModule[] = [
    {
      id: 'cash',
      title: 'Estadías y Caja',
      subtitle: 'Cobros y Turnos',
      description: 'Gestión de caja, cobro parcial o total y grupos en sala.',
      href: '/dashboard/cash',
      icon: Wallet,
      color: 'from-[#fbbf24]/20 to-[#f59e0b]/10 text-[#fcd34d] border-[#fbbf24]/30',
      badgeColor: 'bg-[#fbbf24]/15 text-[#fcd34d] border-[#fbbf24]/30',
      roleBadge: 'Caja & Sala',
      show: hasRole('ADMINISTRADOR') || hasRole('CAJERO') || hasRole('MESERO'),
    },
    {
      id: 'orders',
      title: 'Consumos y Pedidos',
      subtitle: 'Comandas y Menú',
      description: 'Toma de pedidos por grupo, cortesías y adicionales.',
      href: '/dashboard/orders',
      icon: ShoppingBag,
      color: 'from-[#C659A2]/25 to-[#7c5cff]/15 text-[#f472b6] border-[#C659A2]/30',
      badgeColor: 'bg-[#C659A2]/15 text-[#f472b6] border-[#C659A2]/30',
      roleBadge: 'Mesero & Bar',
      show: hasRole('ADMINISTRADOR') || hasRole('MESERO') || hasRole('COCINERO') || hasRole('CAJERO'),
    },
    {
      id: 'kitchen',
      title: 'Cocina & Bar',
      subtitle: 'Despacho de Pedidos',
      description: 'Comandas en tiempo real, pedidos preparados y entrega.',
      href: '/dashboard/kitchen',
      icon: ChefHat,
      color: 'from-[#fb7185]/20 to-[#f43f5e]/10 text-[#fb7185] border-[#fb7185]/30',
      badgeColor: 'bg-[#fb7185]/15 text-[#fb7185] border-[#fb7185]/30',
      roleBadge: 'Chef & Cocina',
      show: hasRole('ADMINISTRADOR') || hasRole('COCINERO') || hasRole('MESERO'),
    },
    {
      id: 'stays',
      title: 'Control de Mesas',
      subtitle: 'Salas y Tiempo',
      description: 'Cronómetros en sala, mesas activas y tiempos de clientes.',
      href: '/dashboard/stays',
      icon: Clock3,
      color: 'from-[#38bdf8]/20 to-[#0284c7]/10 text-[#7dd3fc] border-[#38bdf8]/30',
      badgeColor: 'bg-[#38bdf8]/15 text-[#7dd3fc] border-[#38bdf8]/30',
      roleBadge: 'Mesero & Sala',
      show: hasRole('ADMINISTRADOR') || hasRole('MESERO') || hasRole('CAJERO'),
    },
    {
      id: 'users',
      title: 'Gestión de Usuarios',
      subtitle: 'Personal y Roles',
      description: 'Administración de cuentas, roles de equipo y accesos.',
      href: '/dashboard/users',
      icon: Users,
      color: 'from-[#8b5cf6]/20 to-[#6d28d9]/10 text-[#c4b5fd] border-[#8b5cf6]/30',
      badgeColor: 'bg-[#8b5cf6]/15 text-[#c4b5fd] border-[#8b5cf6]/30',
      roleBadge: 'Solo Admin',
      show: hasRole('ADMINISTRADOR'),
    },
  ];

  const visibleModules = modules.filter((mod) => mod.show);

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* ── Banner de Bienvenida y Perfil ── */}
      {/*
      <section className="jar-enter relative overflow-hidden rounded-3xl border border-white/8 bg-[#111a2e]/90 p-4 sm:p-7 text-white shadow-[0_20px_50px_rgba(0,0,0,.35)]">
        <div
          aria-hidden="true"
          className="absolute -right-20 -top-20 h-52 w-52 rounded-full bg-[#C659A2]/30 blur-2xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-0 right-24 h-1 w-44 bg-gradient-to-r from-[#FDD263] via-[#FA924B] to-[#F86A7B] pointer-events-none"
        />
        
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FDD263]/15 text-[#FDD263] border border-[#FDD263]/30">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span className="text-[11px] font-black uppercase tracking-widest text-[#FDD263]">
                Jararankhu Anticafé
              </span>
              {currentTime && (
                <span className="text-[11px] font-mono font-bold text-slate-400 bg-white/5 px-2 py-0.5 rounded-md border border-white/10">
                  🕒 {currentTime}
                </span>
              )}
            </div>

            <h1 className="mt-1.5 bg-gradient-to-r from-white via-slate-100 to-[#d8b4fe] bg-clip-text text-xl font-black tracking-tight text-transparent sm:text-3xl">
              Hola, @{user.username}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              Selecciona un módulo para acceder a tu panel de trabajo.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 sm:gap-2 pt-1 sm:pt-0">
            {user.roles.map((role) => (
              <span
                key={role}
                className="rounded-xl border border-[#FDD263]/40 bg-[#FDD263]/10 px-2.5 py-1 text-[11px] sm:text-xs font-black text-[#FDD263] shadow-sm"
              >
                {role}
              </span>
            ))}
          </div>
        </div>
      </section>
      */}
      {/* ── Módulos / Botones de Redirección (2 columnas en celular, responsivo) ── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Compass className="h-4 w-4 text-[#7dd3fc]" />
            Módulos del Sistema ({visibleModules.length})
          </h2>
          <span className="text-[11px] text-slate-500 font-medium">
            Pulsa cualquier botón para entrar
          </span>
        </div>

        {/* Grid de 2 columnas estricto en móvil */}
        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleModules.map((mod) => {
            const Icon = mod.icon;

            return (
              <Link
                key={mod.id}
                href={mod.href}
                className="jar-enter group flex flex-col justify-between rounded-2xl sm:rounded-3xl border border-white/8 bg-[#111a2e]/90 p-3.5 sm:p-5 shadow-[0_15px_35px_rgba(0,0,0,.3)] transition-all duration-300 hover:-translate-y-1 hover:border-white/20 hover:shadow-[0_20px_45px_rgba(0,0,0,.45)] active:scale-[0.97] active:brightness-110 cursor-pointer text-left"
              >
                {/* Cabecera del Botón/Card */}
                <div>
                  <div className="flex items-start justify-between gap-1.5 mb-3 sm:mb-4">
                    <div
                      className={`flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-br border ${mod.color} shadow-inner shrink-0`}
                    >
                      <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                    </div>

                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black uppercase tracking-wide shrink-0 ${mod.badgeColor}`}
                    >
                      {mod.roleBadge}
                    </span>
                  </div>

                  {/* Título & Subtítulo */}
                  <h3 className="text-xs sm:text-base font-black text-white group-hover:text-[#FDD263] transition-colors leading-snug line-clamp-1">
                    {mod.title}
                  </h3>
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-400 line-clamp-1 mt-0.5">
                    {mod.subtitle}
                  </p>

                  {/* Descripción: visible 2 líneas */}
                  <p className="mt-1.5 sm:mt-2 text-[10.5px] sm:text-xs leading-tight sm:leading-relaxed text-slate-400/90 line-clamp-2">
                    {mod.description}
                  </p>
                </div>

                {/* Pie del Botón / Indicador de Redirección */}
                <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-white/8 flex items-center justify-between">
                  <span className="text-[10.5px] sm:text-xs font-black text-slate-300 group-hover:text-white transition flex items-center gap-1">
                    Ingresar
                  </span>
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/5 group-hover:bg-[#FDD263]/20 group-hover:text-[#FDD263] text-slate-400 transition-all duration-300 group-hover:translate-x-0.5">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
