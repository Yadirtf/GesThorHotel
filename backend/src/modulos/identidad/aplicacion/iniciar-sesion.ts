import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { TokenAcceso } from '../dominio/acceso';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { FirmadorTokens } from './puertos/firmador';
import type { GeneradorSecretos } from './puertos/secretos';
import type { RepositorioSesiones } from './puertos/sesiones';
import {
  type DependenciasCredencial,
  type IntentoCredencial,
  VerificarCredencial,
} from './verificar-credencial';

export interface SolicitudInicio extends IntentoCredencial {
  readonly empresaId: string | null;
  /** IP recortada que se guarda con la sesión (IPv4 /24, IPv6 /48). */
  readonly ipAproximada: string;
  readonly agente: string;
  /** Refresh de la cookie que ya traía el navegador: esa sesión se cierra al abrir la nueva. */
  readonly refreshAnterior: string | null;
}

/** Sesión recién abierta: el token va en la respuesta y el refresh en la cookie. */
export interface SesionIniciada {
  readonly acceso: TokenAcceso;
  readonly refresh: string;
}

export interface DependenciasInicio extends DependenciasCredencial {
  readonly sesiones: RepositorioSesiones;
  readonly firmador: FirmadorTokens | null;
  readonly secretos: GeneradorSecretos;
}

/** Inicia sesión con correo o usuario y contraseña (ADR-0012, #61): comprueba la credencial y abre la sesión. */
export class IniciarSesion {
  private readonly verificar: VerificarCredencial;

  constructor(private readonly d: DependenciasInicio) {
    this.verificar = new VerificarCredencial(d);
  }

  async ejecutar(solicitud: SolicitudInicio): Promise<Resultado<SesionIniciada, ErrorSesion>> {
    const { firmador } = this.d;
    if (firmador === null) return fallo(erroresSesion.noConfigurada());
    const credencial = await this.verificar.ejecutar(solicitud);
    if (!credencial.ok) return credencial;
    if (solicitud.refreshAnterior) await this.d.sesiones.cerrar(solicitud.refreshAnterior);

    const refresh = this.d.secretos.refresh();
    const abierta = await this.d.sesiones.abrir({
      cuentaId: credencial.valor.cuentaId,
      empresaId: solicitud.empresaId,
      refresh,
      metodo: 'pwd',
      ip: solicitud.ipAproximada,
      agente: solicitud.agente,
    });
    if (!abierta.ok) {
      return fallo(
        abierta.error === 'elegir-empresa'
          ? erroresSesion.elegirEmpresa()
          : erroresSesion.sinAcceso(),
      );
    }
    const acceso = await firmador.firmar({
      cuentaId: credencial.valor.cuentaId,
      empresaId: abierta.valor.empresaId,
      sesionId: abierta.valor.sesionId,
      metodo: 'pwd',
    });
    return exito({ acceso, refresh });
  }
}
