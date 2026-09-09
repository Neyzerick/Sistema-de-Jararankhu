'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, logout, hasRole, isLoading } = useAuth();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-100">
        <div className="text-center">
          <div className="text-3xl mb-3 animate-bounce">☕</div>
          <p className="text-stone-600 font-medium">Cargando Jararanco Anticafé...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const navItems = [
    { label: 'Inicio', href: '/dashboard', show: true },
    {
      label: 'Gestión de Usuarios',
      href: '/dashboard/users',
      show: hasRole('ADMINISTRADOR'),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-stone-100 text-stone-900">
      {/* Navbar */}
      <header className="bg-stone-900 text-stone-100 sticky top-0 z-50 border-b border-stone-800 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo / Brand */}
            <div className="flex items-center gap-3">
              <Link href="/dashboard" className="flex items-center gap-2">
                <span className="text-2xl">☕</span>
                <span className="font-bold text-lg text-amber-200 tracking-wide">
                  Jararanco
                </span>
              </Link>

              {/* Desktop Nav */}
              <nav className="hidden md:flex items-center gap-1 ml-6">
                {navItems
                  .filter((item) => item.show)
                  .map((item) => {
                    const isActive = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-amber-900/60 text-amber-200'
                            : 'text-stone-300 hover:text-white hover:bg-stone-800'
                        }`}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
              </nav>
            </div>

            {/* User Info & Actions */}
            <div className="hidden md:flex items-center gap-4">
              <div className="text-right">
                <p className="text-sm font-semibold text-stone-100">
                  {user.firstName} {user.lastName}
                </p>
                <div className="flex items-center justify-end gap-1 mt-0.5">
                  {user.roles.map((role) => (
                    <span
                      key={role}
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-800/80 text-amber-200"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              </div>

              <button
                onClick={logout}
                className="px-3 py-1.5 text-xs font-medium text-stone-300 hover:text-white bg-stone-800 hover:bg-red-900/70 border border-stone-700 rounded-md transition-colors"
                title="Cerrar sesión"
              >
                Salir
              </button>
            </div>

            {/* Mobile menu button */}
            <div className="flex md:hidden items-center gap-2">
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 rounded-md text-stone-300 hover:text-white hover:bg-stone-800 focus:outline-none"
                aria-label="Abrir menú"
              >
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  {mobileMenuOpen ? (
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  ) : (
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 6h16M4 12h16M4 18h16"
                    />
                  )}
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-stone-800 bg-stone-900 px-4 pt-3 pb-4 space-y-3">
            {/* User summary */}
            <div className="pb-3 border-b border-stone-800">
              <p className="text-sm font-semibold text-stone-100">
                {user.firstName} {user.lastName} ({user.username})
              </p>
              <div className="flex flex-wrap gap-1 mt-1">
                {user.roles.map((role) => (
                  <span
                    key={role}
                    className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-800/80 text-amber-200"
                  >
                    {role}
                  </span>
                ))}
              </div>
            </div>

            {/* Links */}
            <div className="space-y-1">
              {navItems
                .filter((item) => item.show)
                .map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block px-3 py-2 rounded-md text-sm font-medium text-stone-200 hover:bg-stone-800 hover:text-white"
                  >
                    {item.label}
                  </Link>
                ))}
            </div>

            {/* Logout */}
            <div className="pt-2">
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="w-full text-left px-3 py-2 rounded-md text-sm font-medium text-red-300 hover:bg-red-950/60 hover:text-red-200 transition-colors"
              >
                Cerrar Sesión
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-stone-200 py-4 text-center text-xs text-stone-500">
        Jararanco Anticafé © {new Date().getFullYear()} • Sistema de Gestión
      </footer>
    </div>
  );
}
