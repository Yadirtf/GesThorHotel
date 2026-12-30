import type { Permiso } from '../../../compartido/dominio/permisos';
import type { TemaAviso } from '../../../compartido/dominio/temas-de-evento';
import { temasPermitidos } from '../dominio/temas-permitidos';

/** A qué quedó suscrita una conexión. Lo decide el servidor con el rol, nunca lo pide el cliente. */
export interface Suscripcion {
  readonly empresaId: string;
  readonly sedeId: string;
  readonly sesionId: string;
  readonly temas: readonly TemaAviso[];
}

interface SesionViva {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly sesionId: string;
  readonly metodo: 'pwd' | 'otp' | 'pin' | 'soporte';
  readonly sedeDispositivo: string | null;
}

/** Los cumplen los casos de uso públicos de identidad y de empresas. */
export interface Autenticador {
  ejecutar(token: string, cuentaUso: boolean): Promise<SesionViva | null>;
}
export interface AccesoASede {
  ejecutar(quien: SesionViva, sedeId: string): Promise<readonly Permiso[]>;
}

/** Un WebSocket no pasa por el middleware: sin su contexto, un acceso de soporte no quedaría en solo lectura (ADR-0044). */
export type ComoPeticion = <T>(trabajo: () => Promise<T>) => Promise<T>;

export type Autorizacion =
  | { readonly tipo: 'suscrita'; readonly suscripcion: Suscripcion }
  | { readonly tipo: 'sin-sesion' | 'sin-permiso' };

/**
 * Las mismas dos preguntas de las guardas HTTP, una sola vez por conexión: ¿la sesión sigue viva? ¿qué puede hacer en
 * esa sede? Tener la pantalla abierta no cuenta como uso de un dispositivo compartido (ADR-0018).
 */
export class AutorizarConexion {
  constructor(
    private readonly autenticador: Autenticador,
    private readonly acceso: AccesoASede,
    private readonly comoPeticion: ComoPeticion,
  ) {}

  ejecutar(token: string, sedePedida: string): Promise<Autorizacion> {
    return this.comoPeticion(() => this.revisar(token, sedePedida));
  }

  private async revisar(token: string, sedePedida: string): Promise<Autorizacion> {
    const sesion = await this.autenticador.ejecutar(token, false);
    if (!sesion) return { tipo: 'sin-sesion' };
    const sedeId = sedePedida.toLowerCase();
    const temas = temasPermitidos(await this.acceso.ejecutar(sesion, sedeId));
    if (temas.length === 0) return { tipo: 'sin-permiso' };
    const { empresaId, sesionId } = sesion;
    return { tipo: 'suscrita', suscripcion: { empresaId, sedeId, sesionId, temas } };
  }
}
