'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import titulo from '../../public/img/jararankhu-titulo.png';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, hasRole, isLoading } = useAuth();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (isLoading)
    return <div className="min-h-screen flex items-center justify-center bg-[#1C2627]">
      <div className="text-center">
        <div className="animate-bounce mb-3">
          <Image src={titulo} alt="Jararankhu" priority className="mx-auto mb-6 h-auto w-full max-w-[16rem]" />
        </div>
        <p className="text-stone-200 font-semibold">Cargando Jararankhu Anticafé...</p>
      </div>
    </div>
  if (!user) return null;

  const navItems = [
    { label: 'Inicio', href: '/dashboard', icon: '⌂', show: true },
    { label: 'Estadías y Mesas', href: '/dashboard/stays', icon: '⏱️', show: hasRole('ADMINISTRADOR') || hasRole('CAJERO') || hasRole('MESERO') },
    { label: 'Caja y Cobros', href: '/dashboard/cash', icon: '💵', show: hasRole('ADMINISTRADOR') || hasRole('CAJERO') },
    { label: 'Usuarios', href: '/dashboard/users', icon: '♙', show: hasRole('ADMINISTRADOR') },
  ];


  return (
    <div className="min-h-screen bg-[#fffafb] text-[#1C2627]">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#1C2627] shadow-lg shadow-[#1C2627]/20">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3"><Link href="/dashboard" className="flex items-center">
            <Image src={titulo} alt="Jararankhu Anticafé" priority className="h-auto w-32 sm:w-36" />
          </Link>
            <nav className="ml-3 hidden items-center gap-1 md:flex">
              {navItems.filter((item) => item.show).map((item) => {
                const active = pathname === item.href;
                return <Link key={item.href} href={item.href} className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${active ? 'bg-[#C659A2] text-white shadow-sm' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}>
                  <span className="mr-1.5">
                    {item.icon}
                  </span>{item.label}
                </Link>;
              })}
            </nav>
          </div>
          <div className="hidden items-center gap-4 md:flex">
            <div className="text-right">
              <p className="text-sm font-bold text-white">@{user.username}</p>
              <div className="mt-1 flex justify-end gap-1">{user.roles.map((role) => <span key={role} className="rounded-full bg-[#086CA2] px-2 py-0.5 text-[10px] font-bold text-white">{role}</span>)}
              </div>
            </div><button onClick={logout} className="rounded-xl border border-[#F86A7B]/50 px-3 py-2 text-xs font-bold text-[#FDD263] transition hover:bg-[#F86A7B] hover:text-white">Salir</button>
          </div>
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="rounded-xl p-2 text-white md:hidden" aria-label="Abrir menú"><svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeWidth="2" d={mobileMenuOpen ? 'M6 18L18 6M6 6l12 12' : 'M4 6h16M4 12h16M4 18h16'} /></svg></button>
        </div>
        {mobileMenuOpen && <div className="border-t border-white/10 px-4 pb-4 pt-3 md:hidden">
          <p className="mb-3 text-sm font-bold text-white">@{user.username}</p>
          <div className="space-y-1">{navItems.filter((item) => item.show).map((item) => <Link key={item.href} href={item.href} onClick={() => setMobileMenuOpen(false)} className="block rounded-xl px-3 py-2 text-sm font-semibold text-white/80 hover:bg-white/10">{item.icon} &nbsp;{item.label}</Link>)}</div><button onClick={logout} className="mt-3 w-full rounded-xl bg-[#F86A7B] px-3 py-2 text-left text-sm font-bold text-white">Cerrar sesión</button></div>}
      </header>
      <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">{children}</main>
      <footer className="mt-8 border-t border-[#E388BB]/30 bg-white py-5 text-center text-xs text-[#8A4559]">Jararankhu Anticafé © {new Date().getFullYear()} · Sistema de Gestión</footer>
    </div>
  );
}
