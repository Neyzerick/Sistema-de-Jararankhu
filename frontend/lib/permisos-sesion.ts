// Los campos coinciden con el perfil que devuelve la API de autenticación.
export interface UsuarioSesion {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  accessStatus: 'ACTIVE' | 'INACTIVE';
  mustChangePassword: boolean;
  roles: string[];
}

/**
 * Retorna la ruta principal de inicio/redirección para el usuario según su jerarquía de roles:
 * - ADMINISTRADOR: /dashboard (Inicio general con todos los accesos)
 * - CAJERO: /dashboard/cash (Estadías y Caja)
 * - MESERO: /dashboard/orders (Consumos y Pedidos)
 * - COCINERO: /dashboard/kitchen (Cocina)
 */
export function obtenerRutaInicial(usuario: UsuarioSesion | null | undefined): string {
  if (!usuario || !usuario.roles || usuario.roles.length === 0) return '/login';
  if (usuario.roles.includes('ADMINISTRADOR')) return '/dashboard';
  if (usuario.roles.includes('CAJERO')) return '/dashboard/cash';
  if (usuario.roles.includes('MESERO')) return '/dashboard/orders';
  if (usuario.roles.includes('COCINERO')) return '/dashboard/kitchen';
  return '/dashboard';
}

/**
 * Decide si la interfaz puede mostrar la ruta. El backend comprueba el permiso de cada operación.
 * - Chef (COCINERO): /dashboard, /dashboard/kitchen
 * - Mesero (MESERO): /dashboard, /dashboard/orders
 * - Cajero (CAJERO): /dashboard, /dashboard/cash, /dashboard/orders
 * - Admin (ADMINISTRADOR): acceso a todas las rutas
 */
export function permiteAccesoRuta(rutaActual: string, usuario: UsuarioSesion | null | undefined): boolean {
  if (!usuario) return false;
  const roles = usuario.roles || [];
  const esAdministrador = roles.includes('ADMINISTRADOR');
  const esCajero = roles.includes('CAJERO');
  const esMesero = roles.includes('MESERO');
  const esCocinero = roles.includes('COCINERO');

  if (rutaActual.startsWith('/dashboard/users') || rutaActual.startsWith('/dashboard/settings') || rutaActual.startsWith('/dashboard/reports')) {
    return esAdministrador;
  }
  if (rutaActual.startsWith('/dashboard/cash')) {
    return esAdministrador || esCajero;
  }
  if (rutaActual.startsWith('/dashboard/orders')) {
    return esAdministrador || esCajero || esMesero;
  }
  if (rutaActual.startsWith('/dashboard/kitchen')) {
    return esAdministrador || esCocinero;
  }

  // /dashboard (Inicio) y cualquier subruta general
  return true;
}
