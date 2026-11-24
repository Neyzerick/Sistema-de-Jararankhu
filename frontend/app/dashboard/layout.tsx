'use client';

import { EtiquetaRol } from '@/components/etiqueta-rol';
import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChefHat,
  ClipboardList,
  Home,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
  X,
  BarChart3,
} from 'lucide-react';
import { useSesion } from '@/components/proveedor-sesion';
import { permiteAccesoRuta, obtenerRutaInicial } from '@/lib/permisos-sesion';
import titulo from '../../public/img/jararankhu-titulo.png';
import gecko from '../../public/img/logo-jararankhu-transparente.png';

type EnlaceNavegacion = {
  etiqueta: string;
  ruta?: string;
  icono: React.ReactNode;
  mostrar: boolean;
  soon?: boolean;
};

function MarcaRompecabezas({ claseCss, idDegradado }: { claseCss?: string; idDegradado: string }) {
  return (
    <svg viewBox="0 0 64 64" className={claseCss} fill="none" aria-hidden="true">
      <path
        d="M24 8c0 4.4 3.6 8 8 8s8-3.6 8-8h6a6 6 0 016 6v6c-4.4 0-8 3.6-8 8s3.6 8 8 8v6a6 6 0 01-6 6h-6c0-4.4-3.6-8-8-8s-8 3.6-8 8h-6a6 6 0 01-6-6v-6c4.4 0 8-3.6 8-8s-3.6-8-8-8v-6a6 6 0 016-6h6z"
        fill={`url(#${idDegradado})`}
        opacity="0.9"
      />
      <defs>
        <linearGradient id={idDegradado} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C659A2" />
          <stop offset="0.45" stopColor="#FA924B" />
          <stop offset="1" stopColor="#0387C0" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export default function DisenoPanel({ children: contenido }: { children: React.ReactNode }) {
  const { usuario, cerrarSesion, tieneRol, cargando } = useSesion();
  const rutaActual = usePathname();
  const navegador = useRouter();
  const [menuMovilAbierto, establecerMenuMovilAbierto] = useState(false);
  const usaFondoOscuro =
    rutaActual === '/dashboard' ||
    rutaActual.startsWith('/dashboard/users') ||
    rutaActual.startsWith('/dashboard/reports') ||
    rutaActual.startsWith('/dashboard/settings') ||
    rutaActual.startsWith('/dashboard/orders') ||
    rutaActual.startsWith('/dashboard/cash') || rutaActual.startsWith('/dashboard/kitchen');
  const esPaginaPedidos = rutaActual.startsWith('/dashboard/orders');

  if (cargando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b1220]">
        <div className="text-center">
          <Image src={titulo} alt="Jararankhu" priority className="mx-auto mb-6 h-auto w-full max-w-[16rem] animate-pulse" />
          <p className="font-semibold text-slate-300">Cargando Jararankhu Anticafé...</p>
        </div>
      </div>
    );
  }

  if (!usuario) return null;

  // Proteccion de ruta segun rol: si el usuario no tiene permiso, redirigir a su ruta por defecto
  if (!permiteAccesoRuta(rutaActual, usuario)) {
    navegador.replace(obtenerRutaInicial(usuario));
    return null;
  }

  const enlacesNavegacion: EnlaceNavegacion[] = [
    { etiqueta: 'Inicio', ruta: '/dashboard', icono: <Home className="h-4 w-4" />, mostrar: true },
    {
      etiqueta: 'Gestión de Usuarios',
      ruta: '/dashboard/users',
      icono: <Users className="h-4 w-4" />,
      mostrar: tieneRol('ADMINISTRADOR'),
    },
    {
      etiqueta: 'Estadías y Caja',
      ruta: '/dashboard/cash',
      icono: <Wallet className="h-4 w-4" />,
      mostrar: tieneRol('ADMINISTRADOR') || tieneRol('CAJERO'),
    },
    {
      etiqueta: 'Consumos y Pedidos',
      ruta: '/dashboard/orders',
      icono: <ShoppingBag className="h-4 w-4" />,
      mostrar: tieneRol('ADMINISTRADOR') || tieneRol('CAJERO') || tieneRol('MESERO'),
    },
    { etiqueta: 'Gastos', icono: <ClipboardList className="h-4 w-4" />, mostrar: tieneRol('ADMINISTRADOR'), soon: true },
    { etiqueta: 'Inventario', icono: <Package className="h-4 w-4" />, mostrar: tieneRol('ADMINISTRADOR'), soon: true },
    { etiqueta: 'Reportes', ruta: '/dashboard/reports', icono: <BarChart3 className="h-4 w-4" />, mostrar: tieneRol('ADMINISTRADOR') },
    {
      etiqueta: 'Cocina',
      ruta: '/dashboard/kitchen',
      icono: <ChefHat className="h-4 w-4" />,
      mostrar: tieneRol('ADMINISTRADOR') || tieneRol('COCINERO'),
    },
  ];

  const enlacesVisibles = enlacesNavegacion.filter((elemento) => elemento.mostrar);

  const barraLateral = (
    <aside className="relative flex h-full w-[16.5rem] shrink-0 flex-col overflow-hidden border-r border-white/8 bg-[#09101c]">
      <Link href="/dashboard" onClick={() => establecerMenuMovilAbierto(false)} className="jar-slide-left flex items-center gap-3 px-5 pb-6 pt-6 hover:opacity-80 transition-opacity">
        <Image src={gecko} alt="Jararankhu" className="h-11 w-11 object-contain" />
        <div>
          <p className="text-sm font-extrabold tracking-tight text-white">Jararankhu</p>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7dd3fc]">Anticafé</p>
        </div>
      </Link>

      <nav className="flex-1 space-y-1 px-3">
        {enlacesVisibles.map((elemento) => {
          const activo = elemento.ruta ? rutaActual === elemento.ruta : false;
          const claseCss = `group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-200 ${activo
            ? 'bg-gradient-to-r from-[#5b4bdb] to-[#7c5cff] text-white shadow-[0_8px_20px_rgba(92,75,219,.35)]'
            : elemento.soon
              ? 'cursor-not-allowed text-slate-500'
              : 'text-slate-300 hover:bg-white/8 hover:text-white'
            }`;

          const contenidoLocal = (
            <>
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${activo ? 'bg-white/15' : 'bg-white/5'}`}>
                {elemento.icono}
              </span>
              <span className="flex-1 text-left">{elemento.etiqueta}</span>
              {elemento.soon && (
                <span className="rounded-full bg-white/8 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-400">
                  Pronto
                </span>
              )}
            </>
          );

          if (!elemento.ruta || elemento.soon) {
            return (
              <span key={elemento.etiqueta} className={claseCss} title="Módulo en desarrollo">
                {contenidoLocal}
              </span>
            );
          }

          return (
            <Link key={elemento.ruta} href={elemento.ruta} onClick={() => establecerMenuMovilAbierto(false)} className={claseCss}>
              {contenidoLocal}
            </Link>
          );
        })}
      </nav>

      {tieneRol('ADMINISTRADOR') && (
        <div className="mt-auto px-3 pb-5 pt-4">
          <Link
            href="/dashboard/settings"
            onClick={() => establecerMenuMovilAbierto(false)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-200 ${
              rutaActual.startsWith('/dashboard/settings')
                ? 'bg-gradient-to-r from-[#5b4bdb] to-[#7c5cff] text-white shadow-[0_8px_20px_rgba(92,75,219,.35)]'
                : 'text-slate-300 hover:bg-white/8 hover:text-white'
            }`}
          >
            <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${rutaActual.startsWith('/dashboard/settings') ? 'bg-white/15' : 'bg-white/5'}`}>
              <Settings className="h-4 w-4" />
            </span>
            Configuración
          </Link>
        </div>
      )}

      <MarcaRompecabezas
        idDegradado="sidebar-puzzle-a"
        claseCss="jar-puzzle pointer-events-none absolute -bottom-4 -left-3 h-28 w-28 opacity-80"
      />
      <MarcaRompecabezas
        idDegradado="sidebar-puzzle-b"
        claseCss="pointer-events-none absolute -bottom-2 left-16 h-16 w-16 opacity-50 [animation-delay:1.2s]"
      />
    </aside>
  );

  return (
    <div className={`flex h-screen overflow-hidden ${usaFondoOscuro ? 'bg-[#0d1528] text-slate-100' : 'bg-[#fffafb] text-[#1C2627]'}`}>
      <div className="hidden lg:block">{barraLateral}</div>

      {menuMovilAbierto && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/55"
            aria-label="Cerrar menú"
            onClick={() => establecerMenuMovilAbierto(false)}
          />
          <div className="relative h-full w-[16.5rem]">{barraLateral}</div>
        </div>
      )}

      <div className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden">
        {/* <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">*/}
        <header
          className={`shrink-0 z-40 flex h-[4.25rem] items-center justify-between px-4 sm:px-6 ${usaFondoOscuro
            ? 'border-b border-white/8 bg-[#0d1528]/90 backdrop-blur-md'
            : 'border-b border-[#1C2627]/10 bg-[#1C2627] text-white'
            }`}
        >{/* <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">*/}
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-xl p-2 text-white/80 hover:bg-white/10 lg:hidden"
              aria-label="Abrir menú"
              onClick={() => establecerMenuMovilAbierto(true)}
            >
              {menuMovilAbierto ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href="/dashboard" onClick={() => establecerMenuMovilAbierto(false)} className="jar-enter flex items-center hover:opacity-80 transition-opacity">
              <Image src={titulo} alt="Jararankhu Anticafé" priority className="h-auto w-28 lg:hidden" />
            </Link>
          </div>

          <div className="flex items-center gap-3">

            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-1 sm:pr-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#7c5cff] to-[#C659A2] text-xs font-bold text-white">
                {usuario.username.slice(0, 1).toUpperCase()}
              </span>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-bold text-white">{usuario.username}</p>
                <EtiquetaRol rol={usuario.roles[0] ?? 'Usuario'} claseCss="text-[10px]" />
              </div>
            </div>
            <button
              type="button"
              onClick={cerrarSesion}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F86A7B]/40 px-3 py-2 text-xs font-bold text-[#FDD263] transition hover:bg-[#F86A7B] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </div>
        </header>

        <div className={`flex-1 ${esPaginaPedidos ? 'overflow-hidden flex flex-col min-h-0' : 'overflow-y-auto'}`}>
          <main className={`w-full flex-1 ${esPaginaPedidos ? 'h-full min-h-0 p-2 sm:p-3 max-w-none flex flex-col' : 'mx-auto max-w-[90rem] p-4 sm:p-6 lg:p-8'}`}>{contenido}</main>

          {!usaFondoOscuro && (
            <footer className="border-t border-[#E388BB]/30 bg-white py-5 text-center text-xs text-[#8A4559]">
              Jararankhu Anticafé © {new Date().getFullYear()} · Sistema de Gestión
            </footer>
          )}
        </div>
      </div>
    </div>
  );
}
