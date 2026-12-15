export interface Usuario {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  accessStatus: 'ACTIVE' | 'INACTIVE';
  mustChangePassword?: boolean;
  roles: string[];
  createdAt: string;
}

export type AltaUsuario = Pick<Usuario, 'firstName' | 'lastName' | 'username' | 'roles'>;
export type CredencialTemporal = {
  titulo: string;
  descripcion: string;
  nombreUsuario: string;
  nombreCompleto: string;
  claveTemporal: string;
};

export type DialogoUsuario =
  | { tipo: 'crear' }
  | { tipo: 'editar' | 'restablecer' | 'eliminar'; usuario: Usuario }
  | { tipo: 'credencial'; datos: CredencialTemporal };
