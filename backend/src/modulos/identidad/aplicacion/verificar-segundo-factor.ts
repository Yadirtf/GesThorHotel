import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { leerCodigoApp, leerCodigoRecuperacion } from '../dominio/segundo-factor';
import type { DependenciasSegundoFactor } from './abrir-desafio';
import { pasoDelCodigo } from './comprobar-codigo';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { SesionIniciada } from './iniciar-sesion';
import type { IntentoDesafio, SesionPorCodigo } from './puertos/segundo-factor';
import { firmarSesionConCodigo } from './sesion-con-codigo';
import { segundosHasta } from './verificar-credencial';

/** El código de la app o, si no tiene el teléfono, uno de recuperación. */
export type CodigoDado =
  | { readonly tipo: 'app'; readonly codigo: string }
  | { readonly tipo: 'recuperacion'; readonly codigo: string };

export interface SolicitudVerificacion {
  readonly desafio: string;
  readonly codigo: CodigoDado;
  readonly ip: string;
  readonly agente: string;
  /** Cookie del dispositivo compartido (#203). */
  readonly dispositivo: string | null;
}

/** Sesión abierta con código; tras un código de recuperación, cuántos le quedan para avisarle. */
export type SesionVerificada = SesionIniciada & { readonly codigosRestantes: number | null };

/**
 * Segundo paso de entrar (#62): con el desafío de la contraseña y el código, abre la sesión. Cada intento se
 * cuenta antes de comprobar nada, en el desafío (5) y en el freno de la cuenta, así una ráfaga en paralelo
 * no prueba más de la cuenta.
 */
export class VerificarSegundoFactor {
  constructor(private readonly d: DependenciasSegundoFactor) {}

  async ejecutar(s: SolicitudVerificacion): Promise<Resultado<SesionVerificada, ErrorSesion>> {
    const { firmador, cifrador } = this.d;
    if (firmador === null || cifrador === null) return fallo(erroresSesion.noConfigurada());
    const intento = await this.d.segundoFactor.contarIntento(s.desafio, 'verificar');
    if (intento === null) return fallo(erroresSesion.desafioInvalido());
    const ahora = this.d.reloj.ahora();
    if (intento.bloqueadoHasta && intento.bloqueadoHasta > ahora) {
      return fallo(erroresSesion.bloqueada(segundosHasta(intento.bloqueadoHasta, ahora)));
    }
    const refresh = this.d.secretos.refresh();
    const { desafio, ip, agente, dispositivo } = s;
    const sesion = { desafio, refresh, ip, agente, dispositivo };
    const abierta =
      s.codigo.tipo === 'app'
        ? await this.conApp(intento, s.codigo.codigo, sesion)
        : await this.conRecuperacion(intento, s.codigo.codigo, sesion);
    // Sin la llave con que se cifró (se rotó y se quitó la _ANTERIOR) nadie puede verificar: 503, no 500.
    if (abierta === 'sin-llave') return fallo(erroresSesion.noConfigurada());
    if (abierta === null) return this.fallar(s.desafio);
    const firmada = await firmarSesionConCodigo(firmador, intento.cuentaId, abierta, refresh);
    if (!firmada.ok) return firmada;
    return exito({ ...firmada.valor, codigosRestantes: abierta.restantes });
  }

  private async conApp(intento: IntentoDesafio, texto: string, sesion: SesionPorCodigo) {
    const codigo = leerCodigoApp(texto);
    const secreto = this.d.cifrador?.descifrar(intento.secreto, intento.cuentaId) ?? null;
    if (secreto === null) return 'sin-llave' as const;
    if (codigo === null) return null;
    const ahora = this.d.reloj.ahora();
    const paso = pasoDelCodigo(this.d.totp, secreto, codigo, ahora, intento.ultimoPaso);
    if (paso === null) return null;
    const abierta = await this.d.segundoFactor.consumir({
      ...sesion,
      secreto: intento.secreto,
      paso,
    });
    return abierta && { ...abierta, restantes: null };
  }

  private async conRecuperacion(intento: IntentoDesafio, texto: string, sesion: SesionPorCodigo) {
    const codigo = leerCodigoRecuperacion(texto);
    if (codigo === null) return null;
    return this.d.segundoFactor.usarCodigoRecuperacion({
      ...sesion,
      cuentaId: intento.cuentaId,
      codigo,
    });
  }

  /** Cuenta el fallo; si con él se cerró el freno, lo dice ya para que la persona no siga probando. */
  private async fallar(desafio: string): Promise<Resultado<never, ErrorSesion>> {
    const hasta = await this.d.segundoFactor.registrarFallo(desafio);
    const ahora = this.d.reloj.ahora();
    if (hasta && hasta > ahora) return fallo(erroresSesion.bloqueada(segundosHasta(hasta, ahora)));
    return fallo(erroresSesion.codigoInvalido());
  }
}
