import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { ServicioSaturado } from '../../../compartido/aplicacion/concurrencia/servicio-saturado';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { VerificadorHumano } from '../../../compartido/aplicacion/puertos/verificador-humano';
import type { TokenAcceso } from '../dominio/acceso';
import { leerCorreo } from '../dominio/correo';
import { pideVerificacion } from '../dominio/tope-correo';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { RepositorioCredenciales } from './puertos/credenciales';
import type { FirmadorTokens } from './puertos/firmador';
import type { RepositorioFrenos } from './puertos/frenos';
import type { Hasheador } from './puertos/hasheador';
import type { GeneradorSecretos } from './puertos/secretos';
import type { RepositorioSesiones } from './puertos/sesiones';
import type { RepositorioTopes } from './puertos/topes';

export interface SolicitudInicio {
  readonly correo: string;
  readonly contrasena: string;
  readonly empresaId: string | null;
  /** IP del cliente; la IPv6 ya llega como su /64, para que cambiar de dirección no burle el freno. */
  readonly ip: string;
  /** IP recortada que se guarda con la sesión (IPv4 /24, IPv6 /48). */
  readonly ipAproximada: string;
  /** IP exacta, solo para que Turnstile la compare con la de quien resolvió el reto. No se guarda. */
  readonly ipCliente: string;
  /** Token de Turnstile, si la app ya lo pidió por el tope suave. */
  readonly verificacionHumana: string | null;
  readonly agente: string;
  /** Refresh de la cookie que ya traía el navegador: esa sesión se cierra al abrir la nueva. */
  readonly refreshAnterior: string | null;
}

/** Sesión recién abierta: el token va en la respuesta y el refresh en la cookie. */
export interface SesionIniciada {
  readonly acceso: TokenAcceso;
  readonly refresh: string;
}

export interface DependenciasInicio {
  readonly credenciales: RepositorioCredenciales;
  readonly hasheador: Hasheador;
  readonly frenos: RepositorioFrenos;
  readonly topes: RepositorioTopes;
  /** null en producción sin Turnstile: entonces no hay tope por correo, solo el freno por pareja. */
  readonly verificador: VerificadorHumano | null;
  readonly sesiones: RepositorioSesiones;
  readonly firmador: FirmadorTokens | null;
  readonly secretos: GeneradorSecretos;
  readonly reloj: Reloj;
}

/**
 * Inicia sesión con correo y contraseña (ADR-0012). El correo que no existe cuesta lo mismo que una contraseña
 * equivocada y da el mismo error; el freno por correo e IP y el tope suave por correo corren antes de
 * calcular nada.
 */
export class IniciarSesion {
  constructor(private readonly d: DependenciasInicio) {}

  async ejecutar(solicitud: SolicitudInicio): Promise<Resultado<SesionIniciada, ErrorSesion>> {
    const { firmador } = this.d;
    if (firmador === null) return fallo(erroresSesion.noConfigurada());
    const ahora = this.d.reloj.ahora();
    const correo = solicitud.correo.trim().toLowerCase().slice(0, 254);
    // Sin cupo de Argon2, 503 antes de contar nada: una ola de intentos no empuja al dueño al freno ni al reto.
    if (this.d.hasheador.saturado()) throw new ServicioSaturado(SEGUNDOS_REINTENTO);
    // Bloqueo y conteo en un solo paso atómico, antes del hash: en una ráfaga en paralelo, los intentos que
    // llegan tras el 5.º ni siquiera comprueban la contraseña (ADR-0012).
    const intento = await this.d.frenos.contarIntento(correo, solicitud.ip, ahora);
    if (intento.yaBloqueado && intento.bloqueadoHasta) {
      return fallo(erroresSesion.bloqueada(segundosHasta(intento.bloqueadoHasta, ahora)));
    }
    if (!(await this.pasaElTope(correo, solicitud, ahora))) {
      return fallo(erroresSesion.verificacionRequerida());
    }
    const credencial = leerCorreo(correo).ok ? await this.d.credenciales.leer(correo) : null;
    const valida = credencial
      ? await this.d.hasheador.verificar(credencial.hash, solicitud.contrasena)
      : await this.d.hasheador.compararSinCuenta(solicitud.contrasena).then(() => false);
    if (!credencial || !valida) {
      const hasta = intento.bloqueadoHasta;
      if (!hasta) return fallo(erroresSesion.credencialesInvalidas());
      return fallo(erroresSesion.bloqueada(segundosHasta(hasta, ahora)));
    }
    await this.d.frenos.limpiar(correo, solicitud.ip);
    await this.d.topes.descontar(correo);
    if (credencial.estado === 'suspendida') return fallo(erroresSesion.sinAcceso());
    if (solicitud.refreshAnterior) await this.d.sesiones.cerrar(solicitud.refreshAnterior);

    const refresh = this.d.secretos.refresh();
    const abierta = await this.d.sesiones.abrir({
      cuentaId: credencial.cuentaId,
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
      cuentaId: credencial.cuentaId,
      empresaId: abierta.valor.empresaId,
      sesionId: abierta.valor.sesionId,
      metodo: 'pwd',
    });
    return exito({ acceso, refresh });
  }
  /**
   * Tope suave (#153): pasado el tope por correo desde cualquier IP, se pide Turnstile en vez de bloquear. Se
   * cuenta para cualquier correo, exista o no, para que la respuesta no delate cuáles existen. Sin Turnstile
   * no se aplica: un reto imposible de resolver dejaría fuera al dueño (ADR-0012).
   */
  private async pasaElTope(
    correo: string,
    solicitud: SolicitudInicio,
    ahora: Date,
  ): Promise<boolean> {
    const { verificador } = this.d;
    if (verificador === null) return true;
    const intentos = await this.d.topes.contar(correo, ahora);
    if (!pideVerificacion(intentos)) return true;
    return verificador.verificar(solicitud.verificacionHumana, solicitud.ipCliente, 'sesion');
  }
}

const SEGUNDOS_REINTENTO = 2;

const segundosHasta = (hasta: Date, ahora: Date): number =>
  Math.max(1, Math.ceil((hasta.getTime() - ahora.getTime()) / 1000));
