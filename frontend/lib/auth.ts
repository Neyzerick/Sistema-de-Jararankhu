export interface User {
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
export function getDefaultRouteForUser(user: User | null | undefined): string {
  if (!user || !user.roles || user.roles.length === 0) return '/login';
  if (user.roles.includes('ADMINISTRADOR')) return '/dashboard';
  if (user.roles.includes('CAJERO')) return '/dashboard/cash';
  if (user.roles.includes('MESERO')) return '/dashboard/orders';
  if (user.roles.includes('COCINERO')) return '/dashboard/kitchen';
  return '/dashboard';
}

/**
 * Valida si el usuario tiene permiso para acceder a una ruta determinada:
 * - Chef (COCINERO): /dashboard, /dashboard/kitchen
 * - Mesero (MESERO): /dashboard, /dashboard/orders
 * - Cajero (CAJERO): /dashboard, /dashboard/cash, /dashboard/orders
 * - Admin (ADMINISTRADOR): acceso a todas las rutas
 */
export function isRouteAllowedForUser(pathname: string, user: User | null | undefined): boolean {
  if (!user) return false;
  const roles = user.roles || [];
  const isAdmin = roles.includes('ADMINISTRADOR');
  const isCajero = roles.includes('CAJERO');
  const isMesero = roles.includes('MESERO');
  const isCocinero = roles.includes('COCINERO');

  if (pathname.startsWith('/dashboard/users') || pathname.startsWith('/dashboard/settings') || pathname.startsWith('/dashboard/reports')) {
    return isAdmin;
  }
  if (pathname.startsWith('/dashboard/cash')) {
    return isAdmin || isCajero;
  }
  if (pathname.startsWith('/dashboard/orders')) {
    return isAdmin || isCajero || isMesero;
  }
  if (pathname.startsWith('/dashboard/kitchen')) {
    return isAdmin || isCocinero;
  }

  // /dashboard (Inicio) y cualquier subruta general
  return true;
}
