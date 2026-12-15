import type { EstadoFreno } from '../../dominio/freno-acceso';

/** Dónde se guardan los fallos de acceso por pareja correo e IP. La clave nunca guarda el correo en claro. */
export interface RepositorioFrenos {
  leer(correo: string, ip: string): Promise<EstadoFreno | null>;
  guardar(correo: string, ip: string, estado: EstadoFreno): Promise<void>;
  limpiar(correo: string, ip: string): Promise<void>;
}

export const REPOSITORIO_FRENOS = Symbol('RepositorioFrenos');
