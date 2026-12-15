import type { ReclamosAcceso } from '../../dominio/acceso';

export interface Perfil {
  readonly nombre: string;
  readonly correo: string;
  readonly empresaId: string;
}

/** Datos de quien tiene la sesión, leídos con su propio contexto (plataforma.mi_cuenta). */
export interface RepositorioPerfil {
  leer(reclamos: ReclamosAcceso): Promise<Perfil | null>;
}

export const REPOSITORIO_PERFIL = Symbol('RepositorioPerfil');
