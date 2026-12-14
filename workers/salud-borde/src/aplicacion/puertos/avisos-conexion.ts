import { type ComprobacionConexion } from '../../dominio/conexion-nucleo.js';

/** Deja constancia de cada comprobación; las que fallan deben poder alertar. */
export interface AvisosConexion {
  informar(comprobacion: ComprobacionConexion): void;
}
