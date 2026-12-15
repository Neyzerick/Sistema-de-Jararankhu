import { useCallback, useEffect, useRef, useState } from 'react';
import { consultarApi } from '@/lib/cliente-api';
import { obtenerMensajeError } from '@/lib/errores';
import type { AltaUsuario, DialogoUsuario, Usuario } from './tipos-usuario';

export function useUsuarios(alEditar: (usuario: Usuario) => void) {
  const [usuarios, establecerUsuarios] = useState<Usuario[]>([]);
  const [cargando, establecerCargando] = useState(true);
  const [error, establecerError] = useState<string | null>(null);
  const [mensajeExito, establecerMensajeExito] = useState<string | null>(null);
  const [dialogo, establecerDialogo] = useState<DialogoUsuario | null>(null);
  const [errorDialogo, establecerErrorDialogo] = useState<string | null>(null);
  const [guardando, establecerGuardando] = useState(false);
  const ocupado = useRef(false);
  const ultimaCarga = useRef(0);

  const consultarUsuarios = useCallback(async () => {
    const carga = ultimaCarga.current + 1;
    ultimaCarga.current = carga;
    establecerCargando(true);
    establecerError(null);
    try {
      const lista = await consultarApi<Usuario[]>('/users');
      if (carga === ultimaCarga.current) establecerUsuarios(lista);
    } catch (errorCapturado) {
      if (carga === ultimaCarga.current) establecerError(obtenerMensajeError(errorCapturado, 'Error al cargar usuarios'));
    } finally {
      if (carga === ultimaCarga.current) establecerCargando(false);
    }
  }, []);

  useEffect(() => {
    void consultarUsuarios();
    return () => { ultimaCarga.current += 1; };
  }, [consultarUsuarios]);

  useEffect(() => {
    if (!mensajeExito) return;
    const temporizador = setTimeout(() => establecerMensajeExito(null), 4500);
    return () => clearTimeout(temporizador);
  }, [mensajeExito]);

  function abrirDialogo(siguiente: DialogoUsuario | null) {
    if (ocupado.current) return;
    establecerErrorDialogo(null);
    establecerDialogo(siguiente);
  }

  // Una sola acción administrativa puede quedar en curso. Al completarla, se vuelve a consultar el directorio.
  async function guardar(accion: () => Promise<void>, mensajeError: string) {
    if (ocupado.current) return;
    ocupado.current = true;
    establecerGuardando(true);
    establecerErrorDialogo(null);
    establecerError(null);
    try {
      await accion();
      void consultarUsuarios();
    } catch (errorCapturado) {
      const mensaje = obtenerMensajeError(errorCapturado, mensajeError);
      if (dialogo) establecerErrorDialogo(mensaje);
      else establecerError(mensaje);
    } finally {
      ocupado.current = false;
      establecerGuardando(false);
    }
  }

  const crear = (datos: AltaUsuario) => guardar(async () => {
    const cuenta = await consultarApi<Usuario & { temporaryPassword: string }>('/users', {
      method: 'POST', body: JSON.stringify(datos),
    });
    establecerDialogo({ tipo: 'credencial', datos: {
      titulo: '¡Usuario creado exitosamente!',
      descripcion: `El usuario @${cuenta.username} fue registrado con contraseña temporal. El empleado deberá cambiarla obligatoriamente en su primer inicio de sesión.`,
      nombreCompleto: `${cuenta.firstName} ${cuenta.lastName}`.trim(), nombreUsuario: cuenta.username, claveTemporal: cuenta.temporaryPassword,
    } });
  }, 'Error al crear usuario');

  const editar = (usuario: Usuario, datos: Partial<AltaUsuario>) => guardar(async () => {
    const cuenta = await consultarApi<Usuario>(`/users/${usuario.id}/profile`, {
      method: 'PATCH', body: JSON.stringify(datos),
    });
    alEditar(cuenta);
    establecerDialogo(null);
    establecerMensajeExito('Usuario actualizado correctamente.');
  }, 'Error al editar usuario');

  // El servidor emite una clave temporal que el administrador entrega al empleado.
  const restablecer = (usuario: Usuario) => guardar(async () => {
    const respuesta = await consultarApi<{ temporaryPassword: string }>(`/users/${usuario.id}/reset-password`, { method: 'POST' });
    establecerDialogo({ tipo: 'credencial', datos: {
      titulo: '¡Contraseña temporal generada con éxito!',
      descripcion: `Se restableció el acceso para @${usuario.username}. Entrega esta contraseña temporal al empleado. Deberá cambiarla obligatoriamente en su próximo inicio de sesión.`,
      nombreCompleto: `${usuario.firstName || ''} ${usuario.lastName || ''}`.trim() || usuario.username,
      nombreUsuario: usuario.username, claveTemporal: respuesta.temporaryPassword,
    } });
  }, 'Error al restablecer contraseña');

  const cambiarAcceso = (usuario: Usuario) => guardar(async () => {
    await consultarApi(`/users/${usuario.id}/toggle-active`, { method: 'PATCH' });
    establecerMensajeExito(`Usuario @${usuario.username} ${usuario.accessStatus === 'ACTIVE' ? 'desactivado' : 'activado'} correctamente.`);
  }, 'Error al cambiar estado de acceso');

  const eliminar = (usuario: Usuario) => guardar(async () => {
    const respuesta = await consultarApi<{ message: string }>(`/users/${usuario.id}`, { method: 'DELETE' });
    establecerDialogo(null);
    establecerMensajeExito(respuesta.message || 'Usuario eliminado exitosamente.');
  }, 'Error al eliminar usuario');

  return { usuarios, cargando, error, establecerError, mensajeExito, establecerMensajeExito, consultarUsuarios, dialogo,
    abrirDialogo, errorDialogo, guardando, crear, editar, restablecer, cambiarAcceso, eliminar };
}
