import type { OfertaEscrita } from '@gesthor/catalogo';
import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';

export interface Borrador extends OfertaEscrita {
  readonly revision: number;
}
export interface OfertaPublicada extends OfertaEscrita {
  readonly numero: number;
  /** La revisión del borrador que se publicó. */
  readonly revision: number;
  readonly publicadaEn: Date;
}

export interface OfertaParaEditar {
  readonly borrador: Borrador;
  readonly publicada: OfertaPublicada | null;
}
/**
 * El número que dejó la escritura, o por qué no se hizo: el borrador ya no está en la revisión que se leyó, o la
 * persona dejó de ser operadora mientras tanto.
 */
export type ResultadoEscritura = number | 'cambio' | 'sin-permiso';

export interface RepositorioOfertas {
  /** La última publicada, o null si nunca se ha publicado. */
  vigente(): Promise<OfertaPublicada | null>;
  /** El borrador y lo publicado, leídos a la vez. */
  paraEditar(): Promise<OfertaParaEditar>;
  /** Devuelve la revisión nueva. */
  guardar(
    sesion: SesionDeOperador,
    revision: number,
    oferta: OfertaEscrita,
  ): Promise<ResultadoEscritura>;
  /** Devuelve el número de la publicación: el mismo si se repite. */
  publicar(sesion: SesionDeOperador, revision: number): Promise<ResultadoEscritura>;
}

export const REPOSITORIO_OFERTAS = Symbol('RepositorioOfertas');
