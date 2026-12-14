import type { ErrorDominio, Resultado } from '@gesthor/dominio';
import type { EmpresaYSede } from '../../dominio/solicitud-registro';
import type { CuentaDueno } from './preparador-cuenta';

export type ErrorGuardarRegistro = ErrorDominio<
  'registro.nit_registrado' | 'registro.correo_registrado'
>;

export interface IdsRegistro {
  readonly empresaId: string;
  readonly sedeId: string;
  readonly cuentaId: string;
}

/** Guarda cuenta, empresa, sede y miembro dueño en una sola transacción: todo o nada. */
export interface RepositorioRegistro {
  guardar(
    empresa: EmpresaYSede,
    dueno: CuentaDueno,
  ): Promise<Resultado<IdsRegistro, ErrorGuardarRegistro>>;
}

export const REPOSITORIO_REGISTRO = Symbol('RepositorioRegistro');
