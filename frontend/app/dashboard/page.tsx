'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';

export default function DashboardPage() {
  const { user, hasRole } = useAuth();

  if (!user) return null;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">
            ¡Hola, {user.firstName}! 👋
          </h1>
          <p className="text-stone-500 text-sm mt-1">
            Bienvenido al panel de control de Jararanco Anticafé.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user.roles.map((role) => (
            <span
              key={role}
              className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300"
            >
              Rol: {role}
            </span>
          ))}
        </div>
      </div>

      {/* Role-based Modules Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Administrador */}
        {hasRole('ADMINISTRADOR') && (
          <div className="bg-white rounded-xl p-5 border border-stone-200 shadow-sm flex flex-col justify-between hover:border-amber-400 transition-colors">
            <div>
              <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center text-xl mb-3">
                👥
              </div>
              <h3 className="font-semibold text-stone-900 text-base">
                Gestión de Usuarios
              </h3>
              <p className="text-stone-500 text-xs mt-1">
                Registra trabajadores, activa/desactiva cuentas y asigna roles.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-stone-100">
              <Link
                href="/dashboard/users"
                className="text-xs font-semibold text-amber-800 hover:text-amber-900 flex items-center gap-1"
              >
                Administrar Usuarios →
              </Link>
            </div>
          </div>
        )}

        {/* Cajero */}
        {(hasRole('CAJERO') || hasRole('ADMINISTRADOR')) && (
          <div className="bg-white rounded-xl p-5 border border-stone-200 shadow-sm flex flex-col justify-between opacity-80">
            <div>
              <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center text-xl mb-3">
                💵
              </div>
              <h3 className="font-semibold text-stone-900 text-base">
                Caja y Pagos
              </h3>
              <p className="text-stone-500 text-xs mt-1">
                Apertura y cierre de turnos, cobros y movimientos de efectivo.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-stone-100">
              <span className="text-xs font-medium text-stone-400">
                Sprint 3 (Próximamente)
              </span>
            </div>
          </div>
        )}

        {/* Mesero */}
        {(hasRole('MESERO') || hasRole('ADMINISTRADOR')) && (
          <div className="bg-white rounded-xl p-5 border border-stone-200 shadow-sm flex flex-col justify-between opacity-80">
            <div>
              <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center text-xl mb-3">
                ⏱️
              </div>
              <h3 className="font-semibold text-stone-900 text-base">
                Estadías y Mesas
              </h3>
              <p className="text-stone-500 text-xs mt-1">
                Control de tiempo de permanencia, mesas y pedidos de clientes.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-stone-100">
              <span className="text-xs font-medium text-stone-400">
                Sprint 2 (Próximamente)
              </span>
            </div>
          </div>
        )}

        {/* Cocinero */}
        {(hasRole('COCINERO') || hasRole('ADMINISTRADOR')) && (
          <div className="bg-white rounded-xl p-5 border border-stone-200 shadow-sm flex flex-col justify-between opacity-80">
            <div>
              <div className="w-10 h-10 rounded-lg bg-orange-100 text-orange-800 flex items-center justify-center text-xl mb-3">
                🍳
              </div>
              <h3 className="font-semibold text-stone-900 text-base">
                Cocina
              </h3>
              <p className="text-stone-500 text-xs mt-1">
                Comandas en curso, preparación de pedidos y bebidas.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-stone-100">
              <span className="text-xs font-medium text-stone-400">
                Fase Cocina (Próximamente)
              </span>
            </div>
          </div>
        )}
      </div>

      {/* System Status info */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 text-amber-900 text-sm">
        <h4 className="font-semibold text-amber-950 mb-1 flex items-center gap-1.5">
          <span>☕</span> Jararanco Anticafé — Estado del Sistema
        </h4>
        <p className="text-amber-800 text-xs leading-relaxed">
          Sprint 1 implementado: Conexión PostgreSQL + Prisma + Autenticación JWT con roles y permisos + Gestión completa de usuarios.
        </p>
      </div>
    </div>
  );
}
