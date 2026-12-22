import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { ServicioSaturado } from '../../../compartido/aplicacion/concurrencia/servicio-saturado';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorPin, erroresPin } from './errores-pin';
import type { SesionIniciada } from './iniciar-sesion';
import type { FirmadorTokens } from './puertos/firmador';
import type { Hasheador } from './puertos/hasheador';
import type { PersonasDelDispositivo, RepositorioPines } from './puertos/pines';
import type { GeneradorSecretos } from './puertos/secretos';
import { SEGUNDOS_REINTENTO, segundosHasta } from './verificar-credencial';

export interface SolicitudPin {
  /** Cookie del dispositivo compartido: sin ella no hay PIN que valga. */
  readonly dispositivo: string | null;
  readonly miembroId: string;
  readonly pin: string;
  readonly refreshAnterior: string | null;
  readonly ipAproximada: string;
  readonly agente: string;
}

export interface DependenciasPin {
  readonly pines: RepositorioPines;
  readonly hasheador: Hasheador;
  readonly firmador: FirmadorTokens | null;
  readonly secretos: GeneradorSecretos;
  readonly reloj: Reloj;
}

/**
 * Cambiar de persona en un dispositivo compartido con un PIN de 6 cifras (#66, ADR-0012). El PIN solo vale junto a la
 * cookie de ese dispositivo. El intento se cuenta antes de comprobarlo: 5 por persona y 20 por dispositivo en 24 horas.
 */
export class EntrarConPin {
  constructor(private readonly d: DependenciasPin) {}

  /** null si el navegador no es un dispositivo compartido: la app muestra solo la contraseña. */
  async personas(dispositivo: string | null): Promise<PersonasDelDispositivo | null> {
    if (dispositivo === null || this.d.firmador === null) return null;
    return this.d.pines.personas(dispositivo);
  }

  async ejecutar(s: SolicitudPin): Promise<Resultado<SesionIniciada, ErrorPin>> {
    const { firmador, pines, hasheador } = this.d;
    if (firmador === null) return fallo(erroresPin.noConfigurado());
    if (s.dispositivo === null) return fallo(erroresPin.sinDispositivo());
    // Sin cupo de Argon2, 503 antes de contar: una ola de intentos no le gasta a nadie sus cinco.
    if (hasheador.saturado()) throw new ServicioSaturado(SEGUNDOS_REINTENTO);
    const intento = await pines.contarIntento(s.dispositivo, s.miembroId);
    if (intento.estado === 'sin-dispositivo') return fallo(erroresPin.sinDispositivo());
    if (intento.estado === 'pide-contrasena') return fallo(erroresPin.bloqueado());
    if (intento.estado === 'dispositivo-bloqueado') {
      const segundos = segundosHasta(intento.hasta, this.d.reloj.ahora());
      return fallo(erroresPin.dispositivoBloqueado(segundos));
    }
    const { hash } = intento;
    if (hash === null) {
      await hasheador.compararSinCuenta(s.pin);
      return fallo(erroresPin.incorrecto());
    }
    if (!(await hasheador.verificar(hash, s.pin))) {
      const bloqueado = await pines.registrarFallo(s.dispositivo, s.miembroId);
      return fallo(bloqueado ? erroresPin.bloqueado() : erroresPin.incorrecto());
    }
    return this.abrir(firmador, s, s.dispositivo, hash);
  }

  private async abrir(
    firmador: FirmadorTokens,
    s: SolicitudPin,
    dispositivo: string,
    hashPin: string,
  ): Promise<Resultado<SesionIniciada, ErrorPin>> {
    const refresh = this.d.secretos.refresh();
    const sesion = await this.d.pines.abrir({
      dispositivo,
      miembroId: s.miembroId,
      hashPin,
      refresh,
      refreshAnterior: s.refreshAnterior,
      ip: s.ipAproximada,
      agente: s.agente,
    });
    // Algo cambió entre comprobar y abrir (baja, PIN nuevo, bloqueo): no se dice qué.
    if (sesion === null) return fallo(erroresPin.incorrecto());
    return exito({ acceso: await firmador.firmar({ ...sesion, metodo: 'pin' }), refresh });
  }
}
