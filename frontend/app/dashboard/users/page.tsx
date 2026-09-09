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
  { id: 'ADMINISTRADOR', label: 'Administrador', color: 'bg-purple-100 text-purple-900 border-purple-300' },
  { id: 'CAJERO', label: 'Cajero', color: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  { id: 'MESERO', label: 'Mesero', color: 'bg-blue-100 text-blue-900 border-blue-300' },
  { id: 'COCINERO', label: 'Cocinero', color: 'bg-orange-100 text-orange-900 border-orange-300' },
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
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-red-800 text-center">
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Gestión de Usuarios</h1>
          <p className="text-stone-500 text-sm mt-0.5">
            Crea trabajadores, asigna roles múltiples y administra el acceso.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-800 hover:bg-amber-900 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
        >
          <span>➕</span> Nuevo Usuario
        </button>
      </div>

      {/* Alerts */}
      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between">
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
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center justify-between">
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
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-stone-500">
            <div className="text-2xl animate-spin mb-2">⏳</div>
            <p className="text-sm">Cargando lista de usuarios...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center text-stone-500 text-sm">
            No se encontraron usuarios registrados.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 text-xs uppercase tracking-wider">
                    <th className="py-3.5 px-6 font-semibold">Usuario</th>
                    <th className="py-3.5 px-6 font-semibold">Nombre Completo</th>
                    <th className="py-3.5 px-6 font-semibold">Roles Asignados</th>
                    <th className="py-3.5 px-6 font-semibold">Estado</th>
                    <th className="py-3.5 px-6 font-semibold text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-stone-50/60 transition-colors">
                      <td className="py-4 px-6 font-medium text-stone-900">
                        @{u.username}
                      </td>
                      <td className="py-4 px-6 text-stone-700">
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
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                              u.isActive ? 'bg-emerald-500' : 'bg-red-500'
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
                          className="px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded border border-amber-200 transition-colors"
                        >
                          Roles
                        </button>
                        <button
                          onClick={() => handleToggleActive(u)}
                          disabled={u.id === currentUser?.id}
                          className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                            u.isActive
                              ? 'text-red-700 bg-red-50 hover:bg-red-100 border-red-200'
                              : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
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
            <div className="md:hidden divide-y divide-stone-100">
              {users.map((u) => (
                <div key={u.id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-stone-900 text-sm">
                        {u.firstName} {u.lastName}
                      </p>
                      <p className="text-stone-500 text-xs">@{u.username}</p>
                    </div>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                        u.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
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
                      className="flex-1 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 rounded border border-amber-200 text-center"
                    >
                      Editar Roles
                    </button>
                    <button
                      onClick={() => handleToggleActive(u)}
                      disabled={u.id === currentUser?.id}
                      className={`flex-1 py-1.5 text-xs font-medium rounded border text-center disabled:opacity-40 ${
                        u.isActive
                          ? 'text-red-700 bg-red-50 border-red-200'
                          : 'text-emerald-700 bg-emerald-50 border-emerald-200'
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
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="font-bold text-lg text-stone-900">Registrar Nuevo Usuario</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-stone-400 hover:text-stone-700 text-lg font-bold"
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
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-700"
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
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-700"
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
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-700"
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
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-700"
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
                            ? 'bg-amber-100 border-amber-600 text-amber-950 ring-1 ring-amber-600'
                            : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        <span>{role.label}</span>
                        <span>{isSelected ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 text-sm font-medium hover:bg-stone-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg bg-amber-800 hover:bg-amber-900 text-white text-sm font-medium disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 border border-stone-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div>
                <h3 className="font-bold text-base text-stone-900">Asignar Roles</h3>
                <p className="text-xs text-stone-500">
                  Usuario: @{selectedUserForRoles.username}
                </p>
              </div>
              <button
                onClick={() => setSelectedUserForRoles(null)}
                className="text-stone-400 hover:text-stone-700 text-lg font-bold"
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
                        ? 'bg-amber-100 border-amber-600 text-amber-950 ring-1 ring-amber-600'
                        : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <span>{role.label}</span>
                    <span className="font-bold">{isSelected ? '✓' : ''}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-stone-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedUserForRoles(null)}
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 text-xs font-medium hover:bg-stone-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveRoles}
                disabled={isSubmitting}
                className="px-3.5 py-1.5 rounded-lg bg-amber-800 hover:bg-amber-900 text-white text-xs font-medium disabled:opacity-50"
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
