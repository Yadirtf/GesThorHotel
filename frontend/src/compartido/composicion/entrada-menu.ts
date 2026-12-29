import type { Permiso } from '../dominio/roles';
import type { NombreIcono } from '../ui/iconos';

/** Bloques del menú, en el orden en que se ven: el trabajo del día, la sede y quien la administra. */
export const GRUPOS_MENU = ['principal', 'sede', 'administracion'] as const;
export type GrupoMenu = (typeof GRUPOS_MENU)[number];

/** Una tarea frecuente de la funcionalidad, para Inicio: un verbo y su destino. */
export interface AtajoMenu {
  readonly ruta: string;
  readonly texto: string;
}

/**
 * Dónde aparece una funcionalidad en el menú y qué hace falta para verla (#68). Se declara en su composicion.ts:
 * agregar una pantalla al menú no toca app/. Ocultarla es comodidad: quien decide es la API en cada petición.
 */
export interface EntradaMenu {
  readonly ruta: string;
  readonly texto: string;
  readonly icono: NombreIcono;
  readonly grupo: GrupoMenu;
  /** Posición dentro del grupo; no se repite. */
  readonly orden: number;
  readonly permiso: Permiso;
  /** También la abre este permiso, con una versión propia: quien limpia ve solo lo suyo (#89). */
  readonly tambienCon?: { readonly permiso: Permiso; readonly atajo: AtajoMenu };
  /** Código del módulo opcional al que pertenece (ADR-0011). Sin él, es del núcleo y siempre está. */
  readonly modulo?: string;
  /** Se abre también con PIN en un dispositivo compartido (#66). Sin él, pide antes la contraseña, como la API. */
  readonly conPin?: boolean;
  readonly atajo?: AtajoMenu;
  /** La segunda tarea más frecuente; en Inicio va justo después. */
  readonly otroAtajo?: AtajoMenu & { readonly icono: NombreIcono };
}
