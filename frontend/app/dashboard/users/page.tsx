'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CheckCheck,
  Filter,
  KeyRound,
  Plus,
  Power,
  Search,
  Shield,
  Sparkles,
  Trash2,
  UserCog,
  Users,
  X,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';

interface UserData {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  accessStatus: 'PENDING_ACTIVATION' | 'ACTIVE' | 'INACTIVE';
  mustChangePassword?: boolean;
  roles: string[];
  createdAt: string;
}

const AVAILABLE_ROLES = [
  { id: 'ADMINISTRADOR', label: 'Administrador', chip: 'bg-[#6d28d9]/30 text-[#c4b5fd] border-[#8b5cf6]/40' },
  { id: 'CAJERO', label: 'Cajero', chip: 'bg-[#0369a1]/30 text-[#7dd3fc] border-[#38bdf8]/35' },
  { id: 'MESERO', label: 'Mesero', chip: 'bg-[#b45309]/25 text-[#fcd34d] border-[#fbbf24]/35' },
  { id: 'COCINERO', label: 'Cocinero', chip: 'bg-[#be123c]/25 text-[#fda4af] border-[#fb7185]/35' },
];

const AVATAR_TONES = [
  'from-[#7c5cff] to-[#C659A2]',
  'from-[#C659A2] to-[#F86A7B]',
  'from-[#0387C0] to-[#7c5cff]',
  'from-[#FA924B] to-[#C659A2]',
  'from-[#058148] to-[#0387C0]',
  'from-[#EBB744] to-[#F86A7B]',
];

const PAGE_SIZE = 8;

function avatarTone(name: string) {
  const sum = (name || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

function initials(user: { firstName?: string; lastName?: string; username: string }) {
  if (user.firstName && user.lastName) {
    return `${user.firstName[0]}${user.lastName[0]}`.toUpperCase();
  }
  const parts = user.username.replace(/[._-]/g, ' ').split(' ').filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return user.username.slice(0, 2).toUpperCase();
}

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

function IconAction({
  label,
  onClick,
  disabled,
  tone,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone: 'violet' | 'cyan' | 'rose' | 'emerald' | 'amber';
  children: React.ReactNode;
}) {
  const tones = {
    violet: 'border-[#8b5cf6]/40 text-[#c4b5fd] hover:bg-[#8b5cf6]/20 hover:shadow-[0_0_14px_rgba(139,92,246,.45)]',
    cyan: 'border-[#38bdf8]/35 text-[#7dd3fc] hover:bg-[#0387C0]/20 hover:shadow-[0_0_14px_rgba(56,189,248,.4)]',
    rose: 'border-[#fb7185]/40 text-[#fda4af] hover:bg-[#F86A7B]/20 hover:shadow-[0_0_14px_rgba(248,106,123,.4)]',
    emerald: 'border-[#34d399]/35 text-[#6ee7b7] hover:bg-[#058148]/20 hover:shadow-[0_0_14px_rgba(5,129,72,.4)]',
    amber: 'border-[#fbbf24]/40 text-[#fcd34d] hover:bg-[#EBB744]/15 hover:shadow-[0_0_14px_rgba(251,191,36,.35)]',
  };

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-[#0b1220]/60 transition duration-200 hover:scale-110 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:scale-100 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

export default function UsersManagementPage() {
  const { user: currentUser, hasRole } = useAuth();
  const [users, setUsers] = useState<UserData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  // Modal de creación de usuario
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    username: '',
    roles: [] as string[],
  });
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal para mostrar contraseña temporal generada (creación o reseteo)
  const [tempPasswordModal, setTempPasswordModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    username: string;
    fullName: string;
    tempPassword: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Modales de acciones
  const [selectedUserForRoles, setSelectedUserForRoles] = useState<UserData | null>(null);
  const [rolesToAssign, setRolesToAssign] = useState<string[]>([]);
  const [userForResetPassword, setUserForResetPassword] = useState<UserData | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserData | null>(null);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(null);

  const fetchUsers = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await apiFetch<UserData[]>('/users');
      setUsers(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al cargar usuarios');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (hasRole('ADMINISTRADOR')) {
      fetchUsers();
    }
  }, [hasRole]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      const fullName = `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase();
      const matchesQuery =
        !q ||
        fullName.includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q));
      const matchesRole = roleFilter === 'ALL' || u.roles.includes(roleFilter);
      const matchesStatus = statusFilter === 'ALL' || u.accessStatus === statusFilter;
      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [users, query, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedUsers = filteredUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [query, roleFilter, statusFilter]);

  if (!hasRole('ADMINISTRADOR')) {
    return (
      <div className="rounded-2xl border border-[#F86A7B]/40 bg-[#F86A7B]/10 p-6 text-center text-[#fda4af]">
        <h2 className="mb-1 text-lg font-bold">Acceso denegado</h2>
        <p className="text-sm">Solo los administradores pueden gestionar usuarios.</p>
      </div>
    );
  }

  const notify = (message: string, ms = 4500) => {
    setSuccessMessage(message);
    setTimeout(() => setSuccessMessage(null), ms);
  };

  // Validar username en tiempo real
  const handleUsernameChange = (value: string) => {
    const clean = value.replace(/\s+/g, '');
    if (value.includes(' ')) {
      setUsernameError('El nombre de usuario no puede contener espacios. Se han eliminado.');
    } else if (clean && !/^[a-zA-Z0-9._-]+$/.test(clean)) {
      setUsernameError('Solo se permiten letras, números, puntos (.), guiones (-) o guiones bajos (_).');
    } else {
      setUsernameError(null);
    }
    setFormData((prev) => ({ ...prev, username: clean.toLowerCase() }));
  };

  // Sugerir username basado en primer nombre y apellido
  const suggestUsername = () => {
    const f = formData.firstName.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const l = formData.lastName.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!f && !l) return;
    const suggested = `${f ? f.replace(/[^a-z0-9]/g, '') : ''}${l ? `.${l.replace(/[^a-z0-9]/g, '')}` : ''}`;
    setFormData((prev) => ({ ...prev, username: suggested }));
    setUsernameError(null);
  };

  const handleToggleActive = async (targetUser: UserData) => {
    if (targetUser.id === currentUser?.id) {
      setError('No puedes desactivar tu propia cuenta de administrador.');
      return;
    }

    try {
      await apiFetch(`/users/${targetUser.id}/toggle-active`, { method: 'PATCH' });
      const willBeActive = targetUser.accessStatus !== 'ACTIVE';
      notify(`Usuario @${targetUser.username} ${willBeActive ? 'activado' : 'desactivado'} correctamente.`);
      fetchUsers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al cambiar estado de acceso');
    }
  };

  const handleResetPassword = async () => {
    if (!userForResetPassword) return;
    setIsSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; username: string; temporaryPassword: string }>(
        `/users/${userForResetPassword.id}/reset-password`,
        { method: 'POST' }
      );
      const target = userForResetPassword;
      setUserForResetPassword(null);
      fetchUsers();

      // Mostrar modal con la nueva contraseña temporal
      setTempPasswordModal({
        isOpen: true,
        title: '¡Contraseña temporal generada con éxito!',
        description: `Se restableció el acceso para @${target.username}. Entrega esta contraseña temporal al empleado. Deberá cambiarla obligatoriamente en su próximo inicio de sesión.`,
        username: target.username,
        fullName: `${target.firstName || ''} ${target.lastName || ''}`.trim() || target.username,
        tempPassword: res.temporaryPassword,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al restablecer contraseña');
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
      notify(res.message || 'Usuario eliminado exitosamente.', 5000);
      fetchUsers();
    } catch (err: unknown) {
      setDeleteErrorMessage(err instanceof Error ? err.message : 'Error al eliminar usuario');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.firstName.trim()) {
      setError('El primer nombre es obligatorio.');
      return;
    }
    if (!formData.lastName.trim()) {
      setError('El primer apellido es obligatorio.');
      return;
    }
    if (!formData.username.trim() || formData.username.length < 3) {
      setError('El nombre de usuario debe tener al menos 3 caracteres y no contener espacios.');
      return;
    }
    if (/\s/.test(formData.username)) {
      setError('El nombre de usuario no puede contener espacios.');
      return;
    }
    if (formData.roles.length === 0) {
      setError('Debes asignar al menos un rol al usuario.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiFetch<UserData & { temporaryPassword: string }>('/users', {
        method: 'POST',
        body: JSON.stringify({
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          username: formData.username.trim(),
          roles: formData.roles,
        }),
      });

      setShowCreateModal(false);
      const fullName = `${formData.firstName.trim()} ${formData.lastName.trim()}`;
      const createdUsername = formData.username.trim();
      setFormData({ firstName: '', lastName: '', username: '', roles: [] });
      fetchUsers();

      // Mostrar modal con la contraseña temporal recién creada
      setTempPasswordModal({
        isOpen: true,
        title: '¡Usuario creado exitosamente!',
        description: `El usuario @${createdUsername} fue registrado con contraseña temporal. El empleado deberá cambiarla obligatoriamente en su primer inicio de sesión.`,
        username: createdUsername,
        fullName,
        tempPassword: res.temporaryPassword,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al crear usuario');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveRoles = async () => {
    if (!selectedUserForRoles) return;
    if (rolesToAssign.length === 0) {
      setError('El usuario debe tener al menos un rol.');
      return;
    }

    setIsSubmitting(true);
    try {
      await apiFetch(`/users/${selectedUserForRoles.id}/roles`, {
        method: 'PATCH',
        body: JSON.stringify({ roles: rolesToAssign }),
      });
      setSelectedUserForRoles(null);
      notify('Roles actualizados exitosamente.');
      fetchUsers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al actualizar roles');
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

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const renderStatusBadge = (user: UserData) => {
    if (user.accessStatus === 'ACTIVE') {
      return (
        <div className="flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6ee7b7]">
            <span className="h-2 w-2 rounded-full bg-[#34d399] shadow-[0_0_8px_#34d399]" />
            Activo
          </span>
          {user.mustChangePassword && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300" title="Debe cambiar su contraseña en el próximo inicio de sesión">
              <KeyRound className="h-2.5 w-2.5" /> Clave temporal
            </span>
          )}
        </div>
      );
    }
    if (user.accessStatus === 'PENDING_ACTIVATION') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fcd34d]">
          <span className="h-2 w-2 rounded-full bg-[#fbbf24] shadow-[0_0_8px_#fbbf24]" />
          Pendiente
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fda4af]">
        <span className="h-2 w-2 rounded-full bg-[#fb7185] shadow-[0_0_8px_#fb7185]" />
        Inactivo
      </span>
    );
  };

  const startIndex = filteredUsers.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(currentPage * PAGE_SIZE, filteredUsers.length);
  const modalShell = 'jar-fade-scale w-full max-w-md space-y-5 rounded-3xl border border-white/10 bg-[#121a2e] p-7 text-slate-100 shadow-2xl sm:p-8';

  return (
    <div className="relative space-y-6 overflow-hidden pb-6">
      <svg
        className="jar-puzzle pointer-events-none absolute -right-10 -top-8 h-36 w-36 opacity-70"
        viewBox="0 0 64 64"
        aria-hidden="true"
      >
        <path
          d="M24 8c0 4.4 3.6 8 8 8s8-3.6 8-8h6a6 6 0 016 6v6c-4.4 0-8 3.6-8 8s3.6 8 8 8v6a6 6 0 01-6 6h-6c0-4.4-3.6-8-8-8s-8 3.6-8 8h-6a6 6 0 01-6-6v-6c4.4 0 8-3.6 8-8s-3.6-8-8-8v-6a6 6 0 016-6h6z"
          fill="url(#users-puzzle)"
        />
        <defs>
          <linearGradient id="users-puzzle" x1="8" y1="8" x2="56" y2="56">
            <stop stopColor="#C659A2" />
            <stop offset="0.5" stopColor="#FA924B" />
            <stop offset="1" stopColor="#0387C0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="jar-enter flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-1 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] text-white shadow-[0_8px_20px_rgba(124,92,255,.35)]">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h1 className="bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-3xl font-extrabold tracking-[-.04em] text-transparent">
              Gestión de Usuarios
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Registra empleados, asigna roles y gestiona contraseñas temporales
            </p>
          </div>
        </div>
      </div>

      {successMessage && (
        <div className="jar-fade-scale flex items-center justify-between rounded-xl border border-[#34d399]/25 bg-[#34d399]/10 p-4 text-sm text-[#6ee7b7]">
          <span>{successMessage}</span>
          <button type="button" onClick={() => setSuccessMessage(null)} className="text-[#6ee7b7]" aria-label="Cerrar aviso">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="jar-fade-scale flex items-center justify-between rounded-xl border border-[#fb7185]/35 bg-[#F86A7B]/10 p-4 text-sm text-[#fda4af]">
          <span>{error}</span>
          <div className="flex items-center gap-3">
            <button type="button" onClick={fetchUsers} className="text-xs underline">
              Reintentar
            </button>
            <button type="button" onClick={() => setError(null)} aria-label="Cerrar error">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <section className="jar-enter-delay overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
        <div className="flex flex-col gap-3 border-b border-white/8 p-4 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre, apellido o @usuario..."
              className="w-full rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
            />
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <UserCog className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="appearance-none rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-8 text-sm text-slate-200 outline-none focus:border-[#7c5cff]"
              >
                <option value="ALL">Todos los roles</option>
                {AVAILABLE_ROLES.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative">
              <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="appearance-none rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-8 text-sm text-slate-200 outline-none focus:border-[#7c5cff]"
              >
                <option value="ALL">Todos los estados</option>
                <option value="ACTIVE">Activo</option>
                <option value="INACTIVE">Inactivo</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormData({ firstName: '', lastName: '', username: '', roles: [] });
                setUsernameError(null);
                setShowCreateModal(true);
              }}
              className="jar-glow inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#7c5cff] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              Agregar nuevo usuario
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="p-12 text-center text-slate-400">
            <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
            <p className="text-sm">Cargando lista de usuarios...</p>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">No se encontraron usuarios con esos filtros.</div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/8 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-4">Empleado / Usuario</th>
                    <th className="px-3 py-4">Roles asignados</th>
                    <th className="px-3 py-4">Estado del acceso</th>
                    <th className="px-5 py-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedUsers.map((u, index) => {
                    const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim();
                    return (
                      <tr
                        key={u.id}
                        className="jar-row-in border-b border-white/6 transition-colors duration-200 hover:bg-white/4"
                        style={{ animationDelay: `${index * 40}ms` }}
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${avatarTone(u.username)}`}
                            >
                              {initials(u)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-bold text-white">
                                {fullName || u.username}
                              </p>
                              <p className="truncate text-xs text-slate-400 font-mono">@{u.username}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-4">
                          <div className="flex flex-wrap gap-1.5">
                            {u.roles.map((role) => {
                              const roleMeta = AVAILABLE_ROLES.find((r) => r.id === role);
                              return (
                                <span
                                  key={role}
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleMeta?.chip || 'border-white/10 text-slate-300'}`}
                                >
                                  {roleMeta?.label || role}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-3 py-4">{renderStatusBadge(u)}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <IconAction
                              label="Cambiar roles"
                              tone="violet"
                              onClick={() => {
                                setSelectedUserForRoles(u);
                                setRolesToAssign([...u.roles]);
                              }}
                            >
                              <Shield className="h-3.5 w-3.5" />
                            </IconAction>
                            <IconAction
                              label="Restablecer contraseña (generar temporal)"
                              tone="cyan"
                              disabled={u.id === currentUser?.id}
                              onClick={() => setUserForResetPassword(u)}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </IconAction>
                            <IconAction
                              label={u.accessStatus === 'ACTIVE' ? 'Desactivar acceso' : 'Activar acceso'}
                              tone={u.accessStatus === 'ACTIVE' ? 'rose' : 'emerald'}
                              disabled={u.id === currentUser?.id}
                              onClick={() => handleToggleActive(u)}
                            >
                              {u.accessStatus === 'ACTIVE' ? <Ban className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
                            </IconAction>
                            <IconAction
                              label="Eliminar usuario"
                              tone="rose"
                              disabled={u.id === currentUser?.id}
                              onClick={() => {
                                setDeleteErrorMessage(null);
                                setUserToDelete(u);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </IconAction>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-white/8 md:hidden">
              {pagedUsers.map((u, index) => {
                const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim();
                return (
                  <div key={u.id} className="jar-row-in space-y-3 p-4" style={{ animationDelay: `${index * 40}ms` }}>
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${avatarTone(u.username)}`}
                      >
                        {initials(u)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white">{fullName || u.username}</p>
                        <p className="truncate text-xs font-mono text-slate-400">@{u.username}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-white/6 pt-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Estado
                      </span>
                      {renderStatusBadge(u)}
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {u.roles.map((role) => {
                        const roleMeta = AVAILABLE_ROLES.find((r) => r.id === role);
                        return (
                          <span
                            key={role}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta?.chip || 'border-white/10 text-slate-300'}`}
                          >
                            {roleMeta?.label || role}
                          </span>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <IconAction
                        label="Cambiar roles"
                        tone="violet"
                        onClick={() => {
                          setSelectedUserForRoles(u);
                          setRolesToAssign([...u.roles]);
                        }}
                      >
                        <Shield className="h-3.5 w-3.5" />
                      </IconAction>
                      <IconAction
                        label="Restablecer contraseña"
                        tone="cyan"
                        disabled={u.id === currentUser?.id}
                        onClick={() => setUserForResetPassword(u)}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </IconAction>
                      <IconAction
                        label={u.accessStatus === 'ACTIVE' ? 'Desactivar' : 'Activar'}
                        tone={u.accessStatus === 'ACTIVE' ? 'rose' : 'emerald'}
                        disabled={u.id === currentUser?.id}
                        onClick={() => handleToggleActive(u)}
                      >
                        {u.accessStatus === 'ACTIVE' ? <Ban className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
                      </IconAction>
                      <IconAction
                        label="Eliminar usuario"
                        tone="rose"
                        disabled={u.id === currentUser?.id}
                        onClick={() => {
                          setDeleteErrorMessage(null);
                          setUserToDelete(u);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconAction>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-white/8 px-5 py-4 text-xs text-slate-400 sm:flex-row">
              <p>
                Mostrando {startIndex} - {endIndex} de {filteredUsers.length} usuarios
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-white/10 p-1.5 text-slate-300 transition hover:bg-white/8 disabled:opacity-30"
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-xs font-bold text-white">
                  {currentPage}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-white/10 p-1.5 text-slate-300 transition hover:bg-white/8 disabled:opacity-30"
                  aria-label="Página siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <p className="text-right text-xs italic text-slate-500">Un gran equipo hace grandes momentos</p>

      {/* Modal Crear Usuario */}
      {showCreateModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0b1220]/70 p-5 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-labelledby="create-user-title">
            <div className={modalShell}>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h3 id="create-user-title" className="text-lg font-extrabold text-white">Registrar nuevo usuario</h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Se generará automáticamente una contraseña temporal de un solo uso.
                  </p>
                </div>
                <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-white" aria-label="Cerrar">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Primer Nombre <span className="text-[#F86A7B]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.firstName}
                      onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                      placeholder="ej. Carlos"
                      className="w-full rounded-xl border border-white/10 bg-[#0b1220] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Primer Apellido <span className="text-[#F86A7B]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.lastName}
                      onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                      placeholder="ej. Pérez"
                      className="w-full rounded-xl border border-white/10 bg-[#0b1220] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-300">
                      Nombre de Usuario (Login) <span className="text-[#F86A7B]">*</span>
                    </label>
                    {(formData.firstName || formData.lastName) && (
                      <button
                        type="button"
                        onClick={suggestUsername}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c4b5fd] hover:text-white transition"
                      >
                        <Sparkles className="h-3 w-3" />
                        Sugerir
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={30}
                    value={formData.username}
                    onChange={(e) => handleUsernameChange(e.target.value)}
                    placeholder="ej. carlos.perez (sin espacios)"
                    className={`w-full rounded-xl border bg-[#0b1220] px-3.5 py-2.5 font-mono text-sm text-white outline-none placeholder:text-slate-500 focus:ring-2 ${
                      usernameError
                        ? 'border-[#fb7185]/60 focus:border-[#fb7185] focus:ring-[#fb7185]/20'
                        : 'border-white/10 focus:border-[#7c5cff] focus:ring-[#7c5cff]/25'
                    }`}
                  />
                  {usernameError ? (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-[#fda4af]">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      {usernameError}
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Una sola palabra sin espacios. Solo letras, números, puntos o guiones.
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-300">
                    Roles asignados <span className="text-[#F86A7B]">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {AVAILABLE_ROLES.map((role) => {
                      const isSelected = formData.roles.includes(role.id);
                      return (
                        <button
                          type="button"
                          key={role.id}
                          onClick={() => toggleRoleSelection(role.id, formData.roles, (roles) => setFormData({ ...formData, roles }))}
                          className={`flex items-center justify-between rounded-lg border p-2.5 text-left text-xs font-semibold transition ${
                            isSelected
                              ? 'border-[#8b5cf6] bg-[#8b5cf6]/20 text-[#c4b5fd]'
                              : 'border-white/10 bg-[#0b1220] text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <span>{role.label}</span>
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-white/5 bg-[#0b1220]/60 p-3 text-[11px] text-slate-400">
                  <p className="font-semibold text-slate-300 mb-0.5">🔑 Contraseña Temporal Automática</p>
                  El sistema generará una contraseña aleatoria y segura. Podrás verla y copiarla inmediatamente para entregársela al empleado.
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
                  <button type="button" onClick={() => setShowCreateModal(false)} className="rounded-xl border border-white/10 px-4 py-2 text-sm font-bold text-slate-300 hover:bg-white/5">
                    Cancelar
                  </button>
                  <button type="submit" disabled={isSubmitting} className="rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                    {isSubmitting ? 'Creando...' : 'Crear usuario'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal Mostrar Contraseña Temporal (después de crear o restablecer) */}
      {tempPasswordModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-[#0b1220]/80 p-5 backdrop-blur-md sm:p-8" role="dialog" aria-modal="true" aria-labelledby="temp-pwd-title">
            <div className={`${modalShell} max-w-md border-[#34d399]/30`}>
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#058148]/25 text-[#6ee7b7]">
                  <KeyRound className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 id="temp-pwd-title" className="text-lg font-extrabold text-white">
                    {tempPasswordModal.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    {tempPasswordModal.description}
                  </p>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0b1220] p-4 text-xs">
                <div className="flex justify-between items-center text-slate-400">
                  <span>Empleado:</span>
                  <span className="font-bold text-white">{tempPasswordModal.fullName}</span>
                </div>
                <div className="flex justify-between items-center text-slate-400">
                  <span>Usuario:</span>
                  <span className="font-mono font-bold text-purple-300">@{tempPasswordModal.username}</span>
                </div>
                <div className="border-t border-white/10 pt-3">
                  <span className="block text-[11px] font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
                    Contraseña Temporal:
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 rounded-xl border border-[#34d399]/40 bg-[#058148]/10 px-3.5 py-2.5 font-mono text-base font-extrabold tracking-wider text-[#6ee7b7]">
                      {tempPasswordModal.tempPassword}
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(tempPasswordModal.tempPassword)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                        copied
                          ? 'border-[#34d399] bg-[#34d399]/20 text-[#6ee7b7]'
                          : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {copied ? <CheckCheck className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copied ? '¡Copiado!' : 'Copiar'}
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-amber-300/80 bg-amber-400/10 border border-amber-400/20 rounded-xl p-2.5">
                ⚠️ <strong>Aviso importante:</strong> Esta contraseña solo se muestra en esta pantalla. Cópiala y entrégala al empleado. El sistema le pedirá cambiarla obligatoriamente en cuanto ingrese.
              </p>

              <div className="flex justify-end border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setTempPasswordModal(null)}
                  className="rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-5 py-2.5 text-sm font-bold text-white hover:brightness-110"
                >
                  Entendido, ya la copié
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal Roles */}
      {selectedUserForRoles && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0b1220]/70 p-5 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-labelledby="roles-title">
            <div className={`${modalShell} max-w-sm`}>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h3 id="roles-title" className="text-base font-extrabold text-white">Asignar roles</h3>
                  <p className="text-xs text-slate-400">Usuario: @{selectedUserForRoles.username}</p>
                </div>
                <button type="button" onClick={() => setSelectedUserForRoles(null)} className="text-slate-400 hover:text-white" aria-label="Cerrar">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-2">
                {AVAILABLE_ROLES.map((role) => {
                  const isSelected = rolesToAssign.includes(role.id);
                  return (
                    <button
                      type="button"
                      key={role.id}
                      onClick={() => toggleRoleSelection(role.id, rolesToAssign, setRolesToAssign)}
                      className={`flex w-full items-center justify-between rounded-lg border p-3 text-left text-sm font-medium transition ${
                        isSelected
                          ? 'border-[#8b5cf6] bg-[#8b5cf6]/20 text-[#c4b5fd]'
                          : 'border-white/10 bg-[#0b1220] text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span>{role.label}</span>
                      {isSelected && <Check className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
                <button type="button" onClick={() => setSelectedUserForRoles(null)} className="rounded-xl border border-white/10 px-3 py-1.5 text-xs font-bold text-slate-300">
                  Cancelar
                </button>
                <button type="button" onClick={handleSaveRoles} disabled={isSubmitting} className="rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                  {isSubmitting ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal Confirmación Restablecer Contraseña */}
      {userForResetPassword && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0b1220]/70 p-5 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-labelledby="reset-pwd-title">
            <div className={`${modalShell} max-w-sm`}>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-cyan-400" />
                  <h3 id="reset-pwd-title" className="text-base font-extrabold text-white">Restablecer contraseña</h3>
                </div>
                <button type="button" onClick={() => setUserForResetPassword(null)} className="text-slate-400 hover:text-white" aria-label="Cerrar">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="text-xs leading-5 text-slate-300">
                ¿Deseas restablecer la contraseña para el empleado{' '}
                <strong className="text-white">
                  {`${userForResetPassword.firstName || ''} ${userForResetPassword.lastName || ''}`.trim() || userForResetPassword.username}
                </strong>{' '}
                (<span className="font-mono text-purple-300">@{userForResetPassword.username}</span>)?
              </p>
              <p className="text-[11px] leading-relaxed text-slate-400 bg-white/5 p-2.5 rounded-xl border border-white/10">
                Se generará una <strong>nueva contraseña temporal aleatoria</strong> y se activará la bandera de cambio obligatorio. Podrás verla y copiarla en la siguiente pantalla para entregársela al empleado.
              </p>
              <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
                <button type="button" onClick={() => setUserForResetPassword(null)} className="rounded-xl border border-white/10 px-3 py-1.5 text-xs font-bold text-slate-300">
                  Cancelar
                </button>
                <button type="button" onClick={handleResetPassword} disabled={isSubmitting} className="rounded-xl bg-gradient-to-r from-[#0387C0] to-[#7c5cff] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                  {isSubmitting ? 'Generando...' : 'Generar nueva contraseña'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal Eliminar */}
      {userToDelete && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0b1220]/70 p-5 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-labelledby="delete-user-title">
            <div className={modalShell}>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F86A7B]/20 text-[#fda4af]">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="delete-user-title" className="text-lg font-extrabold text-white">Eliminar usuario</h3>
                  <p className="text-xs text-slate-400">Se intentará remover permanentemente la cuenta.</p>
                </div>
              </div>
              <div className="space-y-1.5 rounded-2xl border border-white/10 bg-[#0b1220] p-4 text-xs text-slate-200">
                <div>
                  <span className="font-semibold text-slate-500">Empleado:</span>{' '}
                  <span className="font-extrabold">{`${userToDelete.firstName || ''} ${userToDelete.lastName || ''}`.trim() || userToDelete.username}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Usuario:</span> <span className="font-mono">@{userToDelete.username}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Roles:</span> {userToDelete.roles.join(', ')}
                </div>
              </div>
              {deleteErrorMessage && (
                <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3.5 text-xs leading-relaxed text-amber-200">
                  <p className="mb-1 font-bold">Protección de integridad y auditoría</p>
                  <p>{deleteErrorMessage}</p>
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-slate-500">
                Por auditoría financiera, los usuarios con historial de turnos, pagos o mesas no pueden eliminarse. En esos casos usa <strong>Desactivar</strong>.
              </p>
              <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setUserToDelete(null);
                    setDeleteErrorMessage(null);
                  }}
                  disabled={isSubmitting}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-slate-300"
                >
                  Cancelar
                </button>
                <button type="button" onClick={handleDeleteUser} disabled={isSubmitting} className="rounded-xl bg-[#e11d48] px-4 py-2 text-xs font-bold text-white disabled:opacity-60">
                  {isSubmitting ? 'Eliminando...' : 'Sí, eliminar usuario'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
