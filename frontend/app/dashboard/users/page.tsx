'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';

interface UserData {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  roles: string[];
  createdAt: string;
}

const AVAILABLE_ROLES = [
  { id: 'ADMINISTRADOR', label: 'Administrador', color: 'bg-[#E388BB]/25 text-[#8A4559] border-[#C659A2]/40' },
  { id: 'CAJERO', label: 'Cajero', color: 'bg-[#FDD263]/30 text-[#8A4559] border-[#EBB744]/45' },
  { id: 'MESERO', label: 'Mesero', color: 'bg-[#0387C0]/10 text-[#086CA2] border-[#0387C0]/30' },
  { id: 'COCINERO', label: 'Cocinero', color: 'bg-[#FA924B]/20 text-[#8A4559] border-[#FA924B]/40' },
];

export default function UsersManagementPage() {
  const { user: currentUser, hasRole } = useAuth();
  const [users, setUsers] = useState<UserData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modal Crear Usuario
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    firstName: '',
    lastName: '',
    roles: [] as string[],
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal Editar Roles
  const [selectedUserForRoles, setSelectedUserForRoles] = useState<UserData | null>(null);
  const [rolesToAssign, setRolesToAssign] = useState<string[]>([]);

  const fetchUsers = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await apiFetch<UserData[]>('/users');
      setUsers(data);
    } catch (err: any) {
      setError(err.message || 'Error al cargar usuarios');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (hasRole('ADMINISTRADOR')) {
      fetchUsers();
    }
  }, []);

  if (!hasRole('ADMINISTRADOR')) {
    return (
      <div className="rounded-2xl border border-[#F86A7B]/40 bg-[#F86A7B]/10 p-6 text-center text-[#8A4559]">
        <h2 className="text-lg font-bold mb-1">Acceso Denegado</h2>
        <p className="text-sm">Solo los administradores pueden gestionar usuarios.</p>
      </div>
    );
  }

  const handleToggleActive = async (targetUser: UserData) => {
    if (targetUser.id === currentUser?.id) {
      alert('No puedes desactivar tu propio usuario.');
      return;
    }

    try {
      await apiFetch(`/users/${targetUser.id}/toggle-active`, { method: 'PATCH' });
      setSuccessMessage(
        `Usuario ${targetUser.username} ${targetUser.isActive ? 'desactivado' : 'activado'} correctamente.`
      );
      setTimeout(() => setSuccessMessage(null), 4000);
      fetchUsers();
    } catch (err: any) {
      alert(err.message || 'Error al cambiar estado');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.roles.length === 0) {
      alert('Debes asignar al menos un rol al usuario.');
      return;
    }

    setIsSubmitting(true);
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify(formData),
      });
      setShowCreateModal(false);
      setFormData({
        username: '',
        password: '',
        firstName: '',
        lastName: '',
        roles: [],
      });
      setSuccessMessage('Usuario creado exitosamente.');
      setTimeout(() => setSuccessMessage(null), 4000);
      fetchUsers();
    } catch (err: any) {
      alert(err.message || 'Error al crear usuario');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveRoles = async () => {
    if (!selectedUserForRoles) return;
    if (rolesToAssign.length === 0) {
      alert('El usuario debe tener al menos un rol.');
      return;
    }

    setIsSubmitting(true);
    try {
      await apiFetch(`/users/${selectedUserForRoles.id}/roles`, {
        method: 'PATCH',
        body: JSON.stringify({ roles: rolesToAssign }),
      });
      setSelectedUserForRoles(null);
      setSuccessMessage('Roles actualizados exitosamente.');
      setTimeout(() => setSuccessMessage(null), 4000);
      fetchUsers();
    } catch (err: any) {
      alert(err.message || 'Error al actualizar roles');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleRoleSelection = (roleId: string, currentList: string[], setter: (v: string[]) => void) => {
    if (currentList.includes(roleId)) {
      setter(currentList.filter((r) => r !== roleId));
    } else {
      setter([...currentList, roleId]);
    }
  };

  return (
    <div className="jar-enter space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-[.18em] text-[#AB3488]">Administración</p>
          <h1 className="text-3xl font-extrabold tracking-[-.04em] text-[#1C2627]">Gestión de Usuarios</h1>
          <p className="mt-1 text-sm text-[#8A4559]">
            Crea trabajadores, asigna roles múltiples y administra el acceso.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#FA924B] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#C659A2]/20 transition hover:brightness-105"
        >
          <span>➕</span> Nuevo Usuario
        </button>
      </div>

      {/* Alerts */}
      {successMessage && (
        <div className="flex items-center justify-between rounded-xl border border-[#058148]/25 bg-[#058148]/10 p-4 text-sm text-[#058148]">
          <div className="flex items-center gap-2">
            <span>✅</span>
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-900">
            ✕
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-[#F86A7B]/40 bg-[#F86A7B]/10 p-4 text-sm text-[#8A4559]">
          <div className="flex items-center gap-2">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
          <button onClick={fetchUsers} className="underline text-xs ml-4">
            Reintentar
          </button>
        </div>
      )}

      {/* Users Table / Mobile Cards */}
      <div className="overflow-hidden rounded-3xl border border-[#E388BB]/35 bg-white shadow-[0_12px_28px_rgba(138,69,89,.10)]">
        {isLoading ? (
          <div className="p-12 text-center text-[#8A4559]">
            <div className="text-2xl animate-spin mb-2">⏳</div>
            <p className="text-sm">Cargando lista de usuarios...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#8A4559]">
            No se encontraron usuarios registrados.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E388BB]/25 bg-[#fffafb] text-xs uppercase tracking-wider text-[#8A4559]">
                    <th className="py-3.5 px-6 font-semibold">Usuario</th>
                    <th className="py-3.5 px-6 font-semibold">Nombre Completo</th>
                    <th className="py-3.5 px-6 font-semibold">Roles Asignados</th>
                    <th className="py-3.5 px-6 font-semibold">Estado</th>
                    <th className="py-3.5 px-6 font-semibold text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E388BB]/15">
                  {users.map((u) => (
                    <tr key={u.id} className="transition-colors hover:bg-[#fffafb]">
                      <td className="px-6 py-4 font-bold text-[#1C2627]">
                        @{u.username}
                      </td>
                      <td className="px-6 py-4 text-[#8A4559]">
                        {u.firstName} {u.lastName}
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex flex-wrap gap-1.5">
                          {u.roles.map((role) => {
                            const roleMeta = AVAILABLE_ROLES.find((r) => r.id === role);
                            return (
                              <span
                                key={role}
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                  roleMeta?.color || 'bg-stone-100 text-stone-800'
                                }`}
                              >
                                {roleMeta?.label || role}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-4 px-6">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                            u.isActive
                              ? 'border border-[#058148]/25 bg-[#058148]/10 text-[#058148]'
                              : 'border border-[#F86A7B]/40 bg-[#F86A7B]/10 text-[#8A4559]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                              u.isActive ? 'bg-[#058148]' : 'bg-[#F41337]'
                            }`}
                          />
                          {u.isActive ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-right space-x-2">
                        <button
                          onClick={() => {
                            setSelectedUserForRoles(u);
                            setRolesToAssign([...u.roles]);
                          }}
                          className="rounded-lg border border-[#C659A2]/35 bg-[#E388BB]/15 px-2.5 py-1 text-xs font-bold text-[#AB3488] transition hover:bg-[#E388BB]/30"
                        >
                          Roles
                        </button>
                        <button
                          onClick={() => handleToggleActive(u)}
                          disabled={u.id === currentUser?.id}
                          className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                            u.isActive
                              ? 'border-[#F86A7B]/40 bg-[#F86A7B]/10 text-[#8A4559] hover:bg-[#F86A7B]/20'
                              : 'border-[#058148]/25 bg-[#058148]/10 text-[#058148] hover:bg-[#058148]/20'
                          }`}
                        >
                          {u.isActive ? 'Desactivar' : 'Activar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-[#E388BB]/15 md:hidden">
              {users.map((u) => (
                <div key={u.id} className="space-y-3 p-4 transition-colors hover:bg-[#fffafb]">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-[#1C2627]">
                        {u.firstName} {u.lastName}
                      </p>
                      <p className="text-xs text-[#8A4559]">@{u.username}</p>
                    </div>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                        u.isActive
                          ? 'border border-[#058148]/25 bg-[#058148]/10 text-[#058148]'
                          : 'border border-[#F86A7B]/40 bg-[#F86A7B]/10 text-[#8A4559]'
                      }`}
                    >
                      {u.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((role) => {
                      const roleMeta = AVAILABLE_ROLES.find((r) => r.id === role);
                      return (
                        <span
                          key={role}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                            roleMeta?.color || 'bg-stone-100 text-stone-800'
                          }`}
                        >
                          {roleMeta?.label || role}
                        </span>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => {
                        setSelectedUserForRoles(u);
                        setRolesToAssign([...u.roles]);
                      }}
                      className="flex-1 rounded-lg border border-[#C659A2]/35 bg-[#E388BB]/15 py-1.5 text-center text-xs font-bold text-[#AB3488]"
                    >
                      Editar Roles
                    </button>
                    <button
                      onClick={() => handleToggleActive(u)}
                      disabled={u.id === currentUser?.id}
                      className={`flex-1 py-1.5 text-xs font-medium rounded border text-center disabled:opacity-40 ${
                        u.isActive
                          ? 'border-[#F86A7B]/40 bg-[#F86A7B]/10 text-[#8A4559]'
                          : 'border-[#058148]/25 bg-[#058148]/10 text-[#058148]'
                      }`}
                    >
                      {u.isActive ? 'Desactivar' : 'Activar'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Modal: Crear Usuario */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C2627]/60 p-4 backdrop-blur-sm">
          <div className="jar-enter max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-[#E388BB]/45 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E388BB]/25 pb-3">
              <h3 className="text-lg font-extrabold text-[#1C2627]">Registrar Nuevo Usuario</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-lg font-bold text-[#8A4559] hover:text-[#AB3488]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Nombre de Usuario *
                </label>
                <input
                  type="text"
                  required
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  placeholder="ej. carlos.mesero"
                  className="w-full rounded-xl border border-[#E388BB]/45 bg-[#fffafb] px-3.5 py-2 text-sm outline-none focus:border-[#086CA2] focus:ring-2 focus:ring-[#0387C0]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Contraseña * (mínimo 6 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#E388BB]/45 bg-[#fffafb] px-3.5 py-2 text-sm outline-none focus:border-[#086CA2] focus:ring-2 focus:ring-[#0387C0]/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    placeholder="Carlos"
                    className="w-full rounded-xl border border-[#E388BB]/45 bg-[#fffafb] px-3.5 py-2 text-sm outline-none focus:border-[#086CA2] focus:ring-2 focus:ring-[#0387C0]/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Apellido *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    placeholder="Quispe"
                    className="w-full rounded-xl border border-[#E388BB]/45 bg-[#fffafb] px-3.5 py-2 text-sm outline-none focus:border-[#086CA2] focus:ring-2 focus:ring-[#0387C0]/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-2">
                  Roles (puedes asignar varios) *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {AVAILABLE_ROLES.map((role) => {
                    const isSelected = formData.roles.includes(role.id);
                    return (
                      <button
                        type="button"
                        key={role.id}
                        onClick={() =>
                          toggleRoleSelection(role.id, formData.roles, (roles) =>
                            setFormData({ ...formData, roles })
                          )
                        }
                        className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-colors flex items-center justify-between ${
                          isSelected
                            ? 'border-[#C659A2] bg-[#E388BB]/25 text-[#8A4559] ring-1 ring-[#C659A2]'
                            : 'border-[#E388BB]/35 bg-[#fffafb] text-[#8A4559] hover:bg-[#E388BB]/10'
                        }`}
                      >
                        <span>{role.label}</span>
                        <span>{isSelected ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E388BB]/25 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-[#E388BB]/45 px-4 py-2 text-sm font-bold text-[#8A4559] hover:bg-[#fffafb]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-gradient-to-r from-[#C659A2] to-[#F86A7B] px-4 py-2 text-sm font-bold text-white shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? 'Guardando...' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar Roles */}
      {selectedUserForRoles && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C2627]/60 p-4 backdrop-blur-sm">
          <div className="jar-enter w-full max-w-sm space-y-4 rounded-3xl border border-[#E388BB]/45 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E388BB]/25 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1C2627]">Asignar Roles</h3>
                <p className="text-xs text-[#8A4559]">
                  Usuario: @{selectedUserForRoles.username}
                </p>
              </div>
              <button
                onClick={() => setSelectedUserForRoles(null)}
                className="text-lg font-bold text-[#8A4559] hover:text-[#AB3488]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              {AVAILABLE_ROLES.map((role) => {
                const isSelected = rolesToAssign.includes(role.id);
                return (
                  <button
                    type="button"
                    key={role.id}
                    onClick={() =>
                      toggleRoleSelection(role.id, rolesToAssign, setRolesToAssign)
                    }
                    className={`w-full p-3 rounded-lg border text-left text-sm font-medium transition-colors flex items-center justify-between ${
                      isSelected
                        ? 'border-[#C659A2] bg-[#E388BB]/25 text-[#8A4559] ring-1 ring-[#C659A2]'
                        : 'border-[#E388BB]/35 bg-[#fffafb] text-[#8A4559] hover:bg-[#E388BB]/10'
                    }`}
                  >
                    <span>{role.label}</span>
                    <span className="font-bold">{isSelected ? '✓' : ''}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E388BB]/25 pt-3">
              <button
                type="button"
                onClick={() => setSelectedUserForRoles(null)}
                className="rounded-xl border border-[#E388BB]/45 px-3 py-1.5 text-xs font-bold text-[#8A4559] hover:bg-[#fffafb]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveRoles}
                disabled={isSubmitting}
                className="rounded-xl bg-gradient-to-r from-[#C659A2] to-[#F86A7B] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
              >
                {isSubmitting ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
