import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorPin, erroresPin } from './errores-pin';
import type { SesionIniciada } from './iniciar-sesion';
import type { FirmadorTokens } from './puertos/firmador';
import type { Hasheador } from './puertos/hasheador';
import type { PersonasDelDispositivo, RepositorioPines } from './puertos/pines';
import type { GeneradorSecretos } from './puertos/secretos';
import { segundosHasta } from './verificar-credencial';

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
    const { firmador, pines } = this.d;
    if (firmador === null) return fallo(erroresPin.noConfigurado());
    if (s.dispositivo === null) return fallo(erroresPin.sinDispositivo());
    // Con una cookie que no sirve no se toma cupo: nadie de fuera frena a quien entra.
    if ((await pines.personas(s.dispositivo)) === null) return fallo(erroresPin.sinDispositivo());
    const intento = await this.comprobar(s.dispositivo, s);
    if (intento.estado === 'sin-dispositivo') return fallo(erroresPin.sinDispositivo());
    if (intento.estado === 'pide-contrasena') return fallo(erroresPin.bloqueado());
    if (intento.estado === 'dispositivo-bloqueado') {
      const segundos = segundosHasta(intento.hasta, this.d.reloj.ahora());
      return fallo(erroresPin.dispositivoBloqueado(segundos));
    }
    if (intento.hash === null || !intento.coincide) {
      const bloqueado = await pines.registrarFallo(s.dispositivo, s.miembroId);
      return fallo(bloqueado ? erroresPin.bloqueado() : erroresPin.incorrecto());
    }
    return this.abrir(firmador, s, s.dispositivo, intento.hash);
  }

  /** Cuenta y compara con el cupo de Argon2 ya tomado: sin él es un 503 que no le gasta un intento a nadie. */
  private comprobar(dispositivo: string, { miembroId, pin }: SolicitudPin) {
    return this.d.hasheador.conCupo(async (comparar) => {
      const intento = await this.d.pines.contarIntento(dispositivo, miembroId);
      if (intento.estado !== 'admitido') return intento;
      return { ...intento, coincide: await comparar(intento.hash, pin) };
    });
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
