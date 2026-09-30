'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';

interface UserData {
  id: string;
  username: string;
  email: string;
  accessStatus: 'PENDING_ACTIVATION' | 'ACTIVE' | 'INACTIVE';
  roles: string[];
  createdAt: string;
}

const AVAILABLE_ROLES = [
  { id: 'ADMINISTRADOR', label: 'Administrador', color: 'bg-[#E388BB]/25 text-[#8A4559] border-[#C659A2]/40' },
  { id: 'CAJERO', label: 'Cajero', color: 'bg-[#FDD263]/30 text-[#8A4559] border-[#EBB744]/45' },
  { id: 'MESERO', label: 'Mesero', color: 'bg-[#0387C0]/10 text-[#086CA2] border-[#0387C0]/30' },
  { id: 'COCINERO', label: 'Cocinero', color: 'bg-[#FA924B]/20 text-[#8A4559] border-[#FA924B]/40' },
];

function ModalPortal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  if (!mounted) return null;
  return createPortal(children, document.body);
}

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
    email: '',
    roles: [] as string[],
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal Editar Roles
  const [selectedUserForRoles, setSelectedUserForRoles] = useState<UserData | null>(null);
  const [rolesToAssign, setRolesToAssign] = useState<string[]>([]);

  // Modal Confirmar Restablecer Acceso
  const [userForResetAccess, setUserForResetAccess] = useState<UserData | null>(null);

  // Modal Confirmar Eliminación
  const [userToDelete, setUserToDelete] = useState<UserData | null>(null);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(null);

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
      alert('No puedes desactivar tu propia cuenta de administrador.');
      return;
    }

    try {
      await apiFetch(`/users/${targetUser.id}/toggle-active`, { method: 'PATCH' });
      const willBeActive = targetUser.accessStatus !== 'ACTIVE';
      setSuccessMessage(
        `Usuario @${targetUser.username} ${willBeActive ? 'activado' : 'desactivado'} correctamente.`
      );
      setTimeout(() => setSuccessMessage(null), 4500);
      fetchUsers();
    } catch (err: any) {
      alert(err.message || 'Error al cambiar estado de acceso');
    }
  };

  const handleResendActivation = async (targetUser: UserData) => {
    try {
      const res = await apiFetch<{ message: string }>(`/users/${targetUser.id}/resend-activation`, {
        method: 'POST',
      });
      setSuccessMessage(res.message || `Activación reenviada a ${targetUser.email}`);
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      alert(err.message || 'Error al reenviar activación');
    }
  };

  const handleResetAccess = async () => {
    if (!userForResetAccess) return;
    setIsSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>(`/users/${userForResetAccess.id}/reset-access`, {
        method: 'POST',
      });
      setUserForResetAccess(null);
      setSuccessMessage(res.message || 'Instrucciones de recuperación enviadas con éxito.');
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      alert(err.message || 'Error al iniciar restablecimiento');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    setIsSubmitting(true);
    setDeleteErrorMessage(null);
    try {
      const res = await apiFetch<{ message: string }>(`/users/${userToDelete.id}`, {
        method: 'DELETE',
      });
      setUserToDelete(null);
      setSuccessMessage(res.message || 'Usuario eliminado exitosamente.');
      setTimeout(() => setSuccessMessage(null), 5000);
      fetchUsers();
    } catch (err: any) {
      setDeleteErrorMessage(err.message || 'Error al eliminar usuario');
    } finally {
      setIsSubmitting(false);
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
        email: '',
        roles: [],
      });
      setSuccessMessage(
        'Usuario creado exitosamente. Se ha generado y enviado el enlace de activación al correo.'
      );
      setTimeout(() => setSuccessMessage(null), 6000);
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

  const renderStatusBadge = (status: UserData['accessStatus']) => {
    if (status === 'ACTIVE') {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border border-[#058148]/25 bg-[#058148]/10 text-[#058148]">
          <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-[#058148]" />
          Activo
        </span>
      );
    }
    if (status === 'PENDING_ACTIVATION') {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border border-[#EBB744]/45 bg-[#FDD263]/30 text-[#8A4559]">
          <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-[#EBB744]" />
          Pendiente de activación
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border border-[#F86A7B]/40 bg-[#F86A7B]/10 text-[#8A4559]">
        <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-[#F41337]" />
        Inactivo
      </span>
    );
  };

  return (
    <div className="jar-enter space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-[.18em] text-[#AB3488]">Administración</p>
          <h1 className="text-3xl font-extrabold tracking-[-.04em] text-[#1C2627]">Gestión de Usuarios</h1>
          <p className="mt-1 text-sm text-[#8A4559]">
            Cuentas de acceso directo, asignación de roles y control de estado.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#FA924B] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#C659A2]/20 transition hover:brightness-105"
        >
          <span className="text-lg leading-none">+</span> Nuevo Usuario
        </button>
      </div>

      {/* Alerts */}
      {successMessage && (
        <div className="flex items-center justify-between rounded-xl border border-[#058148]/25 bg-[#058148]/10 p-4 text-sm text-[#058148]">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-900">
            ✕
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-[#F86A7B]/40 bg-[#F86A7B]/10 p-4 text-sm text-[#8A4559]">
          <span>{error}</span>
          <button onClick={fetchUsers} className="underline text-xs ml-4">
            Reintentar
          </button>
        </div>
      )}

      {/* Users Table / Mobile Cards */}
      <div className="overflow-hidden rounded-3xl border border-[#E388BB]/35 bg-white shadow-[0_12px_28px_rgba(138,69,89,.10)]">
        {isLoading ? (
          <div className="p-12 text-center text-[#8A4559]">
            <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-[#E388BB] border-t-[#AB3488]" />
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
                    <th className="py-3.5 px-6 font-semibold">Correo Electrónico</th>
                    <th className="py-3.5 px-6 font-semibold">Roles Asignados</th>
                    <th className="py-3.5 px-6 font-semibold">Estado de Acceso</th>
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
                        {u.email}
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
                        {renderStatusBadge(u.accessStatus)}
                      </td>
                      <td className="py-4 px-6 text-right space-x-2">
                        {u.accessStatus === 'PENDING_ACTIVATION' && (
                          <button
                            onClick={() => handleResendActivation(u)}
                            className="rounded-lg border border-[#EBB744]/45 bg-[#FDD263]/25 px-2.5 py-1 text-xs font-bold text-[#8A4559] transition hover:bg-[#FDD263]/40"
                            title="Reenviar enlace para que configure su contraseña"
                          >
                            Reenviar Activación
                          </button>
                        )}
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
                          onClick={() => setUserForResetAccess(u)}
                          className="rounded-lg border border-[#086CA2]/30 bg-[#0387C0]/10 px-2.5 py-1 text-xs font-medium text-[#086CA2] transition hover:bg-[#0387C0]/20"
                          title="Enviar correo seguro para restablecer acceso"
                        >
                          Restablecer Acceso
                        </button>
                        <button
                          onClick={() => handleToggleActive(u)}
                          disabled={u.id === currentUser?.id}
                          className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                            u.accessStatus === 'ACTIVE'
                              ? 'border-[#F86A7B]/40 bg-[#F86A7B]/10 text-[#8A4559] hover:bg-[#F86A7B]/20'
                              : 'border-[#058148]/25 bg-[#058148]/10 text-[#058148] hover:bg-[#058148]/20'
                          }`}
                        >
                          {u.accessStatus === 'ACTIVE' ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          onClick={() => {
                            setDeleteErrorMessage(null);
                            setUserToDelete(u);
                          }}
                          disabled={u.id === currentUser?.id}
                          className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Eliminar usuario del sistema"
                        >
                          Eliminar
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
                      <p className="text-sm font-bold text-[#1C2627]">@{u.username}</p>
                      <p className="text-xs text-[#8A4559]">{u.email}</p>
                    </div>
                    {renderStatusBadge(u.accessStatus)}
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

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {u.accessStatus === 'PENDING_ACTIVATION' && (
                      <button
                        onClick={() => handleResendActivation(u)}
                        className="flex-1 rounded-lg border border-[#EBB744]/45 bg-[#FDD263]/25 py-1.5 text-center text-xs font-bold text-[#8A4559]"
                      >
                        Reenviar Activación
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setSelectedUserForRoles(u);
                        setRolesToAssign([...u.roles]);
                      }}
                      className="flex-1 rounded-lg border border-[#C659A2]/35 bg-[#E388BB]/15 py-1.5 text-center text-xs font-bold text-[#AB3488]"
                    >
                      Roles
                    </button>
                    <button
                      onClick={() => setUserForResetAccess(u)}
                      className="flex-1 rounded-lg border border-[#086CA2]/30 bg-[#0387C0]/10 py-1.5 text-center text-xs font-medium text-[#086CA2]"
                    >
                      Restablecer
                    </button>
                    <button
                      onClick={() => handleToggleActive(u)}
                      disabled={u.id === currentUser?.id}
                      className={`flex-1 py-1.5 text-xs font-medium rounded border text-center disabled:opacity-40 ${
                        u.accessStatus === 'ACTIVE'
                          ? 'border-[#F86A7B]/40 bg-[#F86A7B]/10 text-[#8A4559]'
                          : 'border-[#058148]/25 bg-[#058148]/10 text-[#058148]'
                      }`}
                    >
                      {u.accessStatus === 'ACTIVE' ? 'Desactivar' : 'Activar'}
                    </button>
                    <button
                      onClick={() => {
                        setDeleteErrorMessage(null);
                        setUserToDelete(u);
                      }}
                      disabled={u.id === currentUser?.id}
                      className="flex-1 py-1.5 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-40"
                    >
                      Eliminar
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
        <ModalPortal><div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#1C2627]/60 p-5 sm:p-8 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="create-user-title">
          <div className="jar-enter max-h-[90vh] w-full max-w-md space-y-5 overflow-y-auto rounded-3xl border border-[#E388BB]/45 bg-white p-7 shadow-2xl sm:p-8">
            <div className="flex items-center justify-between border-b border-[#E388BB]/25 pb-3">
              <div>
                <h3 id="create-user-title" className="text-lg font-extrabold text-[#1C2627]">Registrar Nuevo Usuario</h3>
                <p className="text-xs text-[#8A4559] mt-0.5">
                  El usuario establecerá su propia contraseña mediante un enlace de activación seguro.
                </p>
              </div>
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
                  minLength={3}
                  maxLength={50}
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  placeholder="ej. carlos.mesero"
                  className="w-full rounded-xl border border-[#E388BB]/45 bg-[#fffafb] px-3.5 py-2.5 text-sm text-[#1C2627] outline-none placeholder:text-[#8A4559]/70 focus:border-[#086CA2] focus:ring-2 focus:ring-[#0387C0]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Correo Electrónico * (para activación)
                </label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="ej. carlos@jararankhu.local"
                  className="w-full rounded-xl border border-[#E388BB]/45 bg-[#fffafb] px-3.5 py-2.5 text-sm text-[#1C2627] outline-none placeholder:text-[#8A4559]/70 focus:border-[#086CA2] focus:ring-2 focus:ring-[#0387C0]/20"
                />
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
                  {isSubmitting ? 'Creando y enviando activación...' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div></ModalPortal>
      )}

      {/* Modal: Editar Roles */}
      {selectedUserForRoles && (
        <ModalPortal><div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#1C2627]/60 p-5 sm:p-8 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="roles-title">
          <div className="jar-enter w-full max-w-sm space-y-5 rounded-3xl border border-[#E388BB]/45 bg-white p-7 shadow-2xl sm:p-8">
            <div className="flex items-center justify-between border-b border-[#E388BB]/25 pb-3">
              <div>
                <h3 id="roles-title" className="text-base font-extrabold text-[#1C2627]">Asignar Roles</h3>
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
        </div></ModalPortal>
      )}

      {/* Modal: Confirmar Restablecer Acceso */}
      {userForResetAccess && (
        <ModalPortal><div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#1C2627]/60 p-5 sm:p-8 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="reset-access-title">
          <div className="jar-enter w-full max-w-sm space-y-5 rounded-3xl border border-[#E388BB]/45 bg-white p-7 shadow-2xl sm:p-8">
            <div className="flex items-center justify-between border-b border-[#E388BB]/25 pb-3">
              <h3 id="reset-access-title" className="text-base font-extrabold text-[#1C2627]">Restablecer Acceso</h3>
              <button
                onClick={() => setUserForResetAccess(null)}
                className="text-lg font-bold text-[#8A4559] hover:text-[#AB3488]"
              >
                ✕
              </button>
            </div>

            <p className="text-xs leading-5 text-[#8A4559]">
              Se enviará un enlace seguro de recuperación al correo{' '}
              <strong className="text-[#1C2627]">{userForResetAccess.email}</strong>.
              El usuario @{userForResetAccess.username} configurará su nueva contraseña de forma autónoma.
            </p>

            <div className="flex items-center justify-end gap-2 border-t border-[#E388BB]/25 pt-3">
              <button
                type="button"
                onClick={() => setUserForResetAccess(null)}
                className="rounded-xl border border-[#E388BB]/45 px-3 py-1.5 text-xs font-bold text-[#8A4559] hover:bg-[#fffafb]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleResetAccess}
                disabled={isSubmitting}
                className="rounded-xl bg-gradient-to-r from-[#086CA2] to-[#C659A2] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
              >
                {isSubmitting ? 'Enviando...' : 'Confirmar y Enviar'}
              </button>
            </div>
          </div>
        </div></ModalPortal>
      )}

      {/* Modal: Confirmar Eliminación de Usuario */}
      {userToDelete && (
        <ModalPortal><div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#1C2627]/60 p-5 sm:p-8 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="delete-user-title">
          <div className="jar-enter w-full max-w-md space-y-5 rounded-3xl border border-rose-200 bg-white p-7 shadow-2xl sm:p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-lg font-bold text-rose-600">!</div>
              <div>
                <h3 id="delete-user-title" className="text-lg font-extrabold text-[#1C2627]">¿Eliminar Usuario?</h3>
                <p className="text-xs text-[#8A4559]">
                  Se intentará remover permanentemente la cuenta del sistema.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5 text-[#1C2627]">
              <div>
                <span className="font-semibold text-slate-500">Usuario:</span>{' '}
                <span className="font-extrabold text-slate-900">@{userToDelete.username}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Correo:</span>{' '}
                <span>{userToDelete.email}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Roles:</span>{' '}
                <span className="font-semibold">{userToDelete.roles.join(', ')}</span>
              </div>
            </div>

            {deleteErrorMessage && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed space-y-1">
                <p className="font-bold text-amber-950">Protección de Integridad y Auditoría:</p>
                <p>{deleteErrorMessage}</p>
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-slate-500">
              Nota de Seguridad: Por normativas de auditoría financiera, los usuarios con historial de turnos de caja, pagos o mesas no pueden ser purgados físicamente de la base de datos. En esos casos, debes usar la opción <strong>Desactivar</strong>.
            </p>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setUserToDelete(null);
                  setDeleteErrorMessage(null);
                }}
                disabled={isSubmitting}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={isSubmitting}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 transition shadow-sm disabled:opacity-60"
              >
                {isSubmitting ? 'Eliminando...' : 'Sí, Eliminar Usuario'}
              </button>
            </div>
          </div>
        </div></ModalPortal>
      )}
    </div>
  );
}
