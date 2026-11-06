'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  Wallet,
  ShoppingBag,
  ChefHat,
  Users,
  Settings,
  ArrowRight,
  ShieldCheck,
  Coffee,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';

interface DashboardModule {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  badgeText: string;
  badgeStyle: string;
  category: 'OPERATIVO' | 'ADMINISTRACION';
  show: boolean;
}

export default function DashboardPage() {
  const { user, hasRole } = useAuth();

  const isAdmin = hasRole('ADMINISTRADOR');
  const isCajero = hasRole('CAJERO');
  const isMesero = hasRole('MESERO');
  const isCocinero = hasRole('COCINERO');

  // Identificación del rol para la cabecera
  const roleInfo = useMemo(() => {
    if (isAdmin) {
      return {
        label: 'Administrador General',
        badgeStyle: 'bg-[#7c5cff]/20 text-[#c4b5fd] border-[#7c5cff]/40',
        icon: ShieldCheck,
        accentBg: 'from-[#7c5cff]/20 via-[#6366f1]/10 to-transparent',
        accentBorder: 'border-[#7c5cff]/30',
      };
    }
    if (isCajero) {
      return {
        label: 'Cajero / Encargado de Sala',
        badgeStyle: 'bg-[#fbbf24]/20 text-[#fcd34d] border-[#fbbf24]/40',
        icon: Wallet,
        accentBg: 'from-[#fbbf24]/20 via-[#f59e0b]/10 to-transparent',
        accentBorder: 'border-[#fbbf24]/30',
      };
    }
    if (isMesero) {
      return {
        label: 'Mesero / Atención en Sala',
        badgeStyle: 'bg-[#C659A2]/20 text-[#f472b6] border-[#C659A2]/40',
        icon: Coffee,
        accentBg: 'from-[#C659A2]/20 via-[#7c5cff]/10 to-transparent',
        accentBorder: 'border-[#C659A2]/30',
      };
    }
    if (isCocinero) {
      return {
        label: 'Chef / Cocina & Bar',
        badgeStyle: 'bg-[#fb7185]/20 text-[#f43f5e] border-[#fb7185]/40',
        icon: ChefHat,
        accentBg: 'from-[#fb7185]/20 via-[#f43f5e]/10 to-transparent',
        accentBorder: 'border-[#fb7185]/30',
      };
    }
    return {
      label: 'Personal',
      badgeStyle: 'bg-white/10 text-slate-300 border-white/20',
      icon: Users,
      accentBg: 'from-white/10 to-transparent',
      accentBorder: 'border-white/10',
    };
  }, [isAdmin, isCajero, isMesero, isCocinero]);

  // Módulos estrictamente mapeados según el Navbar y permisos:
  // - Chef (COCINERO): Cocina & Bar
  // - Mesero (MESERO): Consumos y Pedidos
  // - Cajero (CAJERO): Estadías y Caja, Consumos y Pedidos
  // - Administrador (ADMINISTRADOR): Todos los módulos
  const modules: DashboardModule[] = useMemo(() => [
    {
      id: 'cash',
      title: 'Estadías y Caja',
      subtitle: 'Cobros y turnos',
      href: '/dashboard/cash',
      icon: Wallet,
      accentColor: 'from-[#fbbf24]/25 to-[#f59e0b]/10 text-[#fcd34d] border-[#fbbf24]/30',
      badgeText: 'Caja & Sala',
      badgeStyle: 'bg-[#fbbf24]/15 text-[#fcd34d] border-[#fbbf24]/30',
      category: 'OPERATIVO',
      show: isAdmin || isCajero,
    },
    {
      id: 'orders',
      title: 'Consumos y Pedidos',
      subtitle: 'Comandas y menú',
      href: '/dashboard/orders',
      icon: ShoppingBag,
      accentColor: 'from-[#C659A2]/25 to-[#7c5cff]/15 text-[#f472b6] border-[#C659A2]/30',
      badgeText: 'Mesero & Bar',
      badgeStyle: 'bg-[#C659A2]/15 text-[#f472b6] border-[#C659A2]/30',
      category: 'OPERATIVO',
      show: isAdmin || isCajero || isMesero,
    },
    {
      id: 'kitchen',
      title: 'Cocina & Bar',
      subtitle: 'Despacho en vivo',
      href: '/dashboard/kitchen',
      icon: ChefHat,
      accentColor: 'from-[#fb7185]/25 to-[#f43f5e]/10 text-[#fb7185] border-[#fb7185]/30',
      badgeText: 'Cocina',
      badgeStyle: 'bg-[#fb7185]/15 text-[#fb7185] border-[#fb7185]/30',
      category: 'OPERATIVO',
      show: isAdmin || isCocinero,
    },
    {
      id: 'users',
      title: 'Gestión de Usuarios',
      subtitle: 'Personal y roles',
      href: '/dashboard/users',
      icon: Users,
      accentColor: 'from-[#8b5cf6]/25 to-[#6d28d9]/10 text-[#c4b5fd] border-[#8b5cf6]/30',
      badgeText: 'Admin',
      badgeStyle: 'bg-[#8b5cf6]/15 text-[#c4b5fd] border-[#8b5cf6]/30',
      category: 'ADMINISTRACION',
      show: isAdmin,
    },
    {
      id: 'settings',
      title: 'Configuración',
      subtitle: 'Catálogo y tarifas',
      href: '/dashboard/settings',
      icon: Settings,
      accentColor: 'from-[#38bdf8]/25 to-[#0284c7]/10 text-[#7dd3fc] border-[#38bdf8]/30',
      badgeText: 'Admin',
      badgeStyle: 'bg-[#38bdf8]/15 text-[#7dd3fc] border-[#38bdf8]/30',
      category: 'ADMINISTRACION',
      show: isAdmin,
    },
  ], [isAdmin, isCajero, isMesero, isCocinero]);

  const operativos = useMemo(() => modules.filter((m) => m.show && m.category === 'OPERATIVO'), [modules]);
  const administracion = useMemo(() => modules.filter((m) => m.show && m.category === 'ADMINISTRACION'), [modules]);

  if (!user) return null;

  const RoleIcon = roleInfo.icon;

  const renderModuleCard = (mod: DashboardModule) => {
    const Icon = mod.icon;
    return (
      <Link
        key={mod.id}
        href={mod.href}
        className="jar-enter group relative flex flex-col justify-between rounded-2xl border border-white/10 bg-[#111a2e]/90 p-3.5 sm:p-4 shadow-[0_10px_30px_rgba(0,0,0,.35)] transition-all duration-200 hover:-translate-y-1 hover:border-white/25 hover:shadow-[0_15px_35px_rgba(0,0,0,.5)] active:scale-95 active:brightness-110 cursor-pointer select-none text-left"
      >
        <div>
          {/* Cabecera del Botón: Icono y Badge */}
          <div className="flex items-start justify-between gap-1.5 mb-2.5 sm:mb-3">
            <div
              className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-gradient-to-br border ${mod.accentColor} shadow-inner shrink-0 group-hover:scale-105 transition-transform`}
            >
              <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>

            <span
              className={`rounded-md border px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black uppercase tracking-wider shrink-0 ${mod.badgeStyle}`}
            >
              {mod.badgeText}
            </span>
          </div>

          {/* Título & Subtítulo conciso */}
          <h3 className="text-xs sm:text-sm font-black text-white group-hover:text-[#FDD263] transition-colors leading-tight line-clamp-1">
            {mod.title}
          </h3>
          <p className="text-[10px] sm:text-xs font-semibold text-slate-400 line-clamp-1 mt-0.5">
            {mod.subtitle}
          </p>
        </div>

        {/* Pie: Botón táctil intuitivo con flecha */}
        <div className="mt-3 sm:mt-4 pt-2 sm:pt-2.5 border-t border-white/8 flex items-center justify-between">
          <span className="text-[10.5px] sm:text-xs font-black text-slate-300 group-hover:text-white transition flex items-center gap-1">
            Ingresar
          </span>
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/5 group-hover:bg-[#FDD263]/20 group-hover:text-[#FDD263] text-slate-400 transition-all duration-200 group-hover:translate-x-0.5">
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>
      </Link>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* ─── Encabezado Principal y Perfil de Rol ─── */}
      <section className={`relative overflow-hidden rounded-2xl sm:rounded-3xl border ${roleInfo.accentBorder} bg-gradient-to-r ${roleInfo.accentBg} bg-[#0e172a] p-4 sm:p-6 shadow-[0_15px_35px_rgba(0,0,0,.4)]`}>
        {/* Adorno luminoso sutil de fondo */}
        <div
          aria-hidden="true"
          className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-[#7c5cff]/15 blur-3xl pointer-events-none"
        />

        <div className="relative space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] sm:text-xs font-black uppercase tracking-wider ${roleInfo.badgeStyle}`}>
              <RoleIcon className="h-3.5 w-3.5" />
              {roleInfo.label}
            </span>
            <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
              <CheckCircle2 className="h-3 w-3" />
              Sesión Activa
            </span>
          </div>

          <h1 className="text-lg sm:text-2xl md:text-3xl font-black text-white tracking-tight">
            Bienvenido, <span className="bg-gradient-to-r from-white via-slate-100 to-[#FDD263] bg-clip-text text-transparent">{user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : `@${user.username}`}</span>
          </h1>
        </div>
      </section>

      {/* ─── Sección 1: Áreas Operativas (Sala, Caja y Cocina) ─── */}
      {operativos.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5 text-[#7dd3fc]" />
              Áreas Operativas
            </h2>
            <span className="text-[10.5px] text-slate-500 font-medium">
              Toca para ingresar
            </span>
          </div>

          {/* Grid de 2 columnas estricto en celular */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4">
            {operativos.map(renderModuleCard)}
          </div>
        </section>
      )}

      {/* ─── Sección 2: Gestión y Administración (Solo Administrador) ─── */}
      {administracion.length > 0 && (
        <section className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#7c5cff]" />
              Gestión y Administración
            </h2>
            <span className="text-[10.5px] text-slate-500 font-medium">
              Solo Administrador
            </span>
          </div>

          {/* Grid de 2 columnas estricto en celular */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4">
            {administracion.map(renderModuleCard)}
          </div>
        </section>
      )}
    </div>
  );
}
