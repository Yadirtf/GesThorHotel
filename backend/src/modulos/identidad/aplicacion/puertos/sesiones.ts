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
}

export interface SesionAbierta {
  readonly sesionId: string;
  readonly empresaId: string;
}

/**
 * - rotada: el refresh era el vigente; ya quedó el nuevo.
 * - gracia: otra pestaña lo rotó hace menos de 30 s; la cookie nueva ya está en el navegador.
 * - reuso: un refresh ya usado volvió a llegar; la sesión quedó revocada.
 * - invalida: no existe, venció, está revocada o la cuenta ya no entra.
 */
export type ResultadoRotacion =
  | { readonly tipo: 'rotada'; readonly sesion: ReclamosAcceso }
  | { readonly tipo: 'gracia' | 'reuso' | 'invalida' };

/** Sesiones en la base (plataforma.sesiones, solo por funciones de gesthor_identidad). */
export interface RepositorioSesiones {
  /** 'segundo-factor': la cuenta debe dar el código para entrar a esa empresa (#62). */
  abrir(
    datos: DatosSesionNueva,
  ): Promise<Resultado<SesionAbierta, 'sin-acceso' | 'elegir-empresa' | 'segundo-factor'>>;
  rotar(refreshActual: string, refreshNuevo: string): Promise<ResultadoRotacion>;
  cerrar(refresh: string): Promise<void>;
  /** La sesión del token sigue viva y su cuenta es miembro activo de su empresa. */
  vigente(reclamos: ReclamosAcceso): Promise<boolean>;
}

export const REPOSITORIO_SESIONES = Symbol('RepositorioSesiones');
