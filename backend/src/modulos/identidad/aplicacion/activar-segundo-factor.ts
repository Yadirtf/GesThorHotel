import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { formatearCodigoRecuperacion, leerCodigoApp } from '../dominio/segundo-factor';
import type { DependenciasSegundoFactor } from './abrir-desafio';
import { pasoDelCodigo } from './comprobar-codigo';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { SesionIniciada } from './iniciar-sesion';
import { firmarSesionConCodigo } from './sesion-con-codigo';

export interface SolicitudActivacion {
  readonly desafio: string;
  readonly codigo: string;
  readonly ip: string;
  readonly agente: string;
  /** Cookie del dispositivo compartido (#203). */
  readonly dispositivo: string | null;
}

/** La sesión y los códigos de recuperación, que la persona ve esta única vez. */
export type SegundoFactorActivado = SesionIniciada & {
  readonly codigosRecuperacion: readonly string[];
};

/**
 * Termina de conectar la app (#62): el primer código prueba que la persona escaneó el secreto. Guarda el
 * secreto y 10 códigos de recuperación, cierra las demás sesiones de la cuenta y abre esta con código.
 */
export class ActivarSegundoFactor {
  constructor(private readonly d: DependenciasSegundoFactor) {}

  async ejecutar(s: SolicitudActivacion): Promise<Resultado<SegundoFactorActivado, ErrorSesion>> {
    const { firmador, cifrador } = this.d;
    if (firmador === null || cifrador === null) return fallo(erroresSesion.noConfigurada());
    const intento = await this.d.segundoFactor.contarIntento(s.desafio, 'inscribir');
    if (intento === null) return fallo(erroresSesion.desafioInvalido());
    const secreto = cifrador.descifrar(intento.secreto, intento.cuentaId);
    if (secreto === null) return fallo(erroresSesion.desafioInvalido());
    const codigo = leerCodigoApp(s.codigo);
    const paso = codigo && pasoDelCodigo(this.d.totp, secreto, codigo, this.d.reloj.ahora(), null);
    if (!paso) return fallo(erroresSesion.codigoInvalido());

    const refresh = this.d.secretos.refresh();
    const codigos = this.d.secretos.codigosRecuperacion();
    const abierta = await this.d.segundoFactor.activar({
      desafio: s.desafio,
      refresh,
      ip: s.ip,
      agente: s.agente,
      dispositivo: s.dispositivo,
      cuentaId: intento.cuentaId,
      secreto: intento.secreto,
      paso,
      codigos,
    });
    if (abierta === 'ya-activo') return fallo(erroresSesion.segundoFactorActivo());
    if (abierta === null) return fallo(erroresSesion.desafioInvalido());
    const firmada = await firmarSesionConCodigo(firmador, intento.cuentaId, abierta, refresh);
    if (!firmada.ok) return firmada;
    return exito({
      ...firmada.valor,
      codigosRecuperacion: codigos.map(formatearCodigoRecuperacion),
    });
  }
}
