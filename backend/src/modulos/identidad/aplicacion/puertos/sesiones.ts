import type { Resultado } from '@gesthor/dominio';
import type { MetodoAcceso, ReclamosAcceso } from '../../dominio/acceso';

export interface DatosSesionNueva {
  readonly cuentaId: string;
  /** Empresa elegida; sin ella sirve si la cuenta pertenece a una sola. */
  readonly empresaId: string | null;
  readonly refresh: string;
  /** Cómo se entró; la sesión lo conserva al renovar. */
  readonly metodo: MetodoAcceso;
  /** IP aproximada que se guarda (IPv4 /24, IPv6 /48): solo para que la persona reconozca sus sesiones. */
  readonly ip: string;
  readonly agente: string;
  /** Cookie del dispositivo compartido (#203), si el navegador la trae: la sesión queda atada a él. */
  readonly dispositivo: string | null;
}

export interface SesionAbierta {
  readonly sesionId: string;
  readonly empresaId: string;
}

/**
 * - rotada: el refresh era el vigente, o el anterior si su reemplazo nunca se usó (#282); ya quedó el nuevo.
 * - gracia: se rotó hace menos de 30 s, por otra pestaña o por una respuesta que se perdió: se reintenta.
 * - reuso: un refresh ya usado volvió a llegar; la sesión quedó revocada.
 * - invalida: no existe, venció, está revocada o la cuenta ya no entra.
 */
export type ResultadoRotacion =
  | { readonly tipo: 'rotada'; readonly sesion: ReclamosAcceso }
  | { readonly tipo: 'gracia' | 'reuso' | 'invalida' };

export interface SesionEnCurso {
  /** Nombre del dispositivo compartido en el que está abierta; null si no es compartido. */
  readonly dispositivo: string | null;
  /** La sede de ese dispositivo; null si no es compartido o lo marcó otra empresa. Una sesión de PIN solo vale ahí. */
  readonly sedeDispositivo: string | null;
}

/** Sesiones en la base (plataforma.sesiones, solo por funciones de gesthor_identidad). */
export interface RepositorioSesiones {
  /** 'segundo-factor': la cuenta debe dar el código para entrar a esa empresa (#62). */
  abrir(
    datos: DatosSesionNueva,
  ): Promise<Resultado<SesionAbierta, 'sin-acceso' | 'elegir-empresa' | 'segundo-factor'>>;
  rotar(refreshActual: string, refreshNuevo: string): Promise<ResultadoRotacion>;
  cerrar(refresh: string): Promise<void>;
  /**
   * La sesión del token sigue viva y su cuenta es miembro activo de su empresa; null si no. En un dispositivo
   * compartido, 15 minutos sin ninguna petición que cuente como uso la terminan (#203).
   */
  enCurso(reclamos: ReclamosAcceso, cuentaUso?: boolean): Promise<SesionEnCurso | null>;
}

export const REPOSITORIO_SESIONES = Symbol('RepositorioSesiones');
