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

export interface RepositorioOfertas {
  /** La última publicada, o null si nunca se ha publicado. */
  vigente(): Promise<OfertaPublicada | null>;
  borrador(): Promise<Borrador>;
  /** La revisión nueva, o null si el borrador ya no está en la que se leyó. */
  guardar(
    sesion: SesionDeOperador,
    revision: number,
    oferta: OfertaEscrita,
  ): Promise<number | null>;
  /** El número de la publicación (el mismo si se repite), o null si el borrador cambió. */
  publicar(sesion: SesionDeOperador, revision: number): Promise<number | null>;
}

export const REPOSITORIO_OFERTAS = Symbol('RepositorioOfertas');
