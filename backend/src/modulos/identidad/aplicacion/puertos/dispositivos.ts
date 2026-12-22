import type { DispositivoInscrito } from '../../dominio/dispositivo-inscrito';
import type { ContextoCuenta } from './gestion-segundo-factor';

/** Quién actúa y en qué sede: del token y de la guarda, nunca del cuerpo. */
export interface ContextoSede extends ContextoCuenta {
  readonly sedeId: string;
}

export interface DispositivoNuevo {
  readonly nombre: string;
  /** El secreto de la cookie; a la base solo llega su SHA-256. */
  readonly token: string;
  /** La cookie que ya traía el navegador: ese dispositivo se apaga. */
  readonly tokenAnterior: string | null;
}

export type ResultadoInscribir =
  | { readonly resultado: 'ok'; readonly id: string; readonly venceEn: Date }
  | { readonly resultado: 'sin-permiso' | 'tope' | 'nombre-repetido' };

/** Dispositivos compartidos en la base (plataforma.dispositivos, migración 0023). La base relee el permiso. */
export interface RepositorioDispositivos {
  inscribir(ctx: ContextoSede, nuevo: DispositivoNuevo): Promise<ResultadoInscribir>;
  deSede(ctx: ContextoSede, tokenActual: string | null): Promise<readonly DispositivoInscrito[]>;
  /** Cierra las sesiones abiertas ahí, menos la de quien lo pide. false si no es de esa sede. */
  revocar(ctx: ContextoSede, dispositivoId: string): Promise<boolean>;
}
