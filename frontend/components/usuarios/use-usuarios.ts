import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import type { AltaUsuario, DialogoUsuario, Usuario } from './tipos-usuario';

export function useUsuarios() {
  const [users, setUsers] = useState<Usuario[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState<DialogoUsuario | null>(null);
  const [errorDialogo, setErrorDialogo] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const ocupado = useRef(false);
  const ultimaCarga = useRef(0);

  const fetchUsers = useCallback(async () => {
    const carga = ultimaCarga.current + 1;
    ultimaCarga.current = carga;
    setIsLoading(true);
    setError(null);
    try {
      const lista = await apiFetch<Usuario[]>('/users');
      if (carga === ultimaCarga.current) setUsers(lista);
    } catch (err) {
      if (carga === ultimaCarga.current) setError(getErrorMessage(err, 'Error al cargar usuarios'));
    } finally {
      if (carga === ultimaCarga.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUsers();
    return () => { ultimaCarga.current += 1; };
  }, [fetchUsers]);

  useEffect(() => {
    if (!successMessage) return;
    const timer = setTimeout(() => setSuccessMessage(null), 4500);
    return () => clearTimeout(timer);
  }, [successMessage]);

  function abrirDialogo(siguiente: DialogoUsuario | null) {
    if (ocupado.current) return;
    setErrorDialogo(null);
    setDialogo(siguiente);
  }

  async function guardar(accion: () => Promise<void>, mensajeError: string) {
    if (ocupado.current) return;
    ocupado.current = true;
    setGuardando(true);
    setErrorDialogo(null);
    setError(null);
    try {
      await accion();
      void fetchUsers();
    } catch (err) {
      const mensaje = getErrorMessage(err, mensajeError);
      if (dialogo) setErrorDialogo(mensaje);
      else setError(mensaje);
    } finally {
      ocupado.current = false;
      setGuardando(false);
    }
  }

  const crear = (datos: AltaUsuario) => guardar(async () => {
    const cuenta = await apiFetch<Usuario & { temporaryPassword: string }>('/users', {
      method: 'POST', body: JSON.stringify(datos),
    });
    setDialogo({ tipo: 'credencial', datos: {
      title: '¡Usuario creado exitosamente!',
      description: `El usuario @${cuenta.username} fue registrado con contraseña temporal. El empleado deberá cambiarla obligatoriamente en su primer inicio de sesión.`,
      fullName: `${cuenta.firstName} ${cuenta.lastName}`.trim(), username: cuenta.username, tempPassword: cuenta.temporaryPassword,
    } });
  }, 'Error al crear usuario');

  const asignarRoles = (usuario: Usuario, roles: string[]) => guardar(async () => {
    await apiFetch(`/users/${usuario.id}/roles`, { method: 'PATCH', body: JSON.stringify({ roles }) });
    setDialogo(null);
    setSuccessMessage('Roles actualizados exitosamente.');
  }, 'Error al actualizar roles');

  const restablecer = (usuario: Usuario) => guardar(async () => {
    const respuesta = await apiFetch<{ temporaryPassword: string }>(`/users/${usuario.id}/reset-password`, { method: 'POST' });
    setDialogo({ tipo: 'credencial', datos: {
      title: '¡Contraseña temporal generada con éxito!',
      description: `Se restableció el acceso para @${usuario.username}. Entrega esta contraseña temporal al empleado. Deberá cambiarla obligatoriamente en su próximo inicio de sesión.`,
      fullName: `${usuario.firstName || ''} ${usuario.lastName || ''}`.trim() || usuario.username,
      username: usuario.username, tempPassword: respuesta.temporaryPassword,
    } });
  }, 'Error al restablecer contraseña');

  const cambiarAcceso = (usuario: Usuario) => guardar(async () => {
    await apiFetch(`/users/${usuario.id}/toggle-active`, { method: 'PATCH' });
    setSuccessMessage(`Usuario @${usuario.username} ${usuario.accessStatus === 'ACTIVE' ? 'desactivado' : 'activado'} correctamente.`);
  }, 'Error al cambiar estado de acceso');

  const eliminar = (usuario: Usuario) => guardar(async () => {
    const respuesta = await apiFetch<{ message: string }>(`/users/${usuario.id}`, { method: 'DELETE' });
    setDialogo(null);
    setSuccessMessage(respuesta.message || 'Usuario eliminado exitosamente.');
  }, 'Error al eliminar usuario');

  return { users, isLoading, error, setError, successMessage, setSuccessMessage, fetchUsers, dialogo,
    abrirDialogo, errorDialogo, guardando, crear, asignarRoles, restablecer, cambiarAcceso, eliminar };
}
