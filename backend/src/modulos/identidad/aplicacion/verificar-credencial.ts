import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { ServicioSaturado } from '../../../compartido/aplicacion/concurrencia/servicio-saturado';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { VerificadorHumano } from '../../../compartido/aplicacion/puertos/verificador-humano';
import { esUsuarioValido, leerIdentificador } from '../../../compartido/dominio/usuario';
import { leerCorreo } from '../dominio/correo';
import { pideVerificacion } from '../dominio/tope-correo';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { Credencial, RepositorioCredenciales } from './puertos/credenciales';
import type { RepositorioFrenos } from './puertos/frenos';
import type { Hasheador } from './puertos/hasheador';
import type { RepositorioTopes } from './puertos/topes';

/** Quién intenta entrar y desde dónde. */
export interface IntentoCredencial {
  /** Correo o usuario, tal como lo escribió. */
  readonly identificador: string;
  readonly contrasena: string;
  /** IP del cliente; la IPv6 ya llega como su /64, para que cambiar de dirección no burle el freno. */
  readonly ip: string;
  /** IP exacta, solo para que Turnstile la compare con la de quien resolvió el reto. No se guarda. */
  readonly ipCliente: string;
  /** Token de Turnstile, si la app ya lo pidió por el tope suave. */
  readonly verificacionHumana: string | null;
}

export interface DependenciasCredencial {
  readonly credenciales: RepositorioCredenciales;
  readonly hasheador: Hasheador;
  readonly frenos: RepositorioFrenos;
  readonly topes: RepositorioTopes;
  /** null solo fuera de producción sin Turnstile: entonces no hay tope por correo, solo el freno por pareja. */
  readonly verificador: VerificadorHumano | null;
  readonly reloj: Reloj;
}

/**
 * Comprueba correo o usuario y contraseña (ADR-0012), para iniciar sesión y para unirse a otro hotel con una
 * cuenta que ya existe (#61). El que no existe cuesta lo mismo que una contraseña equivocada y da el mismo
 * error; el freno por identificador e IP y el tope suave corren antes de calcular nada.
 */
export class VerificarCredencial {
  constructor(private readonly d: DependenciasCredencial) {}

  async ejecutar(intento: IntentoCredencial): Promise<Resultado<Credencial, ErrorSesion>> {
    const ahora = this.d.reloj.ahora();
    const identificador = leerIdentificador(intento.identificador);
    const clave = identificador.valor;
    // Sin cupo de Argon2, 503 antes de contar nada: una ola de intentos no empuja al dueño al freno ni al reto.
    if (this.d.hasheador.saturado()) throw new ServicioSaturado(SEGUNDOS_REINTENTO);
    // Bloqueo y conteo en un solo paso atómico, antes del hash: en una ráfaga en paralelo, los intentos que
    // llegan tras el 5.º ni siquiera comprueban la contraseña (ADR-0012).
    const conteo = await this.d.frenos.contarIntento(clave, intento.ip, ahora);
    if (conteo.yaBloqueado && conteo.bloqueadoHasta) {
      return fallo(erroresSesion.bloqueada(segundosHasta(conteo.bloqueadoHasta, ahora)));
    }
    if (!(await this.pasaElTope(clave, intento, ahora))) {
      return fallo(erroresSesion.verificacionRequerida());
    }
    const bienEscrito =
      identificador.tipo === 'correo' ? leerCorreo(clave).ok : esUsuarioValido(clave);
    const credencial = bienEscrito ? await this.d.credenciales.leer(clave) : null;
    const valida = credencial
      ? await this.d.hasheador.verificar(credencial.hash, intento.contrasena)
      : await this.d.hasheador.compararSinCuenta(intento.contrasena).then(() => false);
    if (!credencial || !valida) {
      const hasta = conteo.bloqueadoHasta;
      if (!hasta) return fallo(erroresSesion.credencialesInvalidas());
      return fallo(erroresSesion.bloqueada(segundosHasta(hasta, ahora)));
    }
    await this.d.frenos.limpiar(clave, intento.ip);
    await this.d.topes.descontar(clave);
    if (credencial.estado === 'suspendida') return fallo(erroresSesion.sinAcceso());
    return exito(credencial);
  }

  /**
   * Tope suave (#153): pasado el tope por identificador desde cualquier IP, se pide Turnstile en vez de
   * bloquear. Se cuenta exista o no, para que la respuesta no delate cuáles existen. Sin Turnstile no se aplica:
   * un reto imposible de resolver dejaría fuera al dueño (ADR-0012).
   */
  private async pasaElTope(clave: string, intento: IntentoCredencial, ahora: Date) {
    const { verificador } = this.d;
    if (verificador === null) return true;
    const intentos = await this.d.topes.contar(clave, ahora);
    if (!pideVerificacion(intentos)) return true;
    return verificador.verificar(intento.verificacionHumana, intento.ipCliente, 'sesion');
  }
}

export const SEGUNDOS_REINTENTO = 2;

export const segundosHasta = (hasta: Date, ahora: Date): number =>
  Math.max(1, Math.ceil((hasta.getTime() - ahora.getTime()) / 1000));
