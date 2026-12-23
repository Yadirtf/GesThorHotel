import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { type ErrorOferta, errorOferta } from '../dominio/errores-oferta';
import type { Borrador, OfertaPublicada, RepositorioOfertas } from './puertos/ofertas';

/** Lo que ve cualquiera: solo lo publicado, nunca el borrador. */
export class ConsultarOferta {
  constructor(private readonly ofertas: RepositorioOfertas) {}

  async vigente(): Promise<Resultado<OfertaPublicada, ErrorOferta>> {
    const oferta = await this.ofertas.vigente();
    return oferta ? exito(oferta) : fallo(errorOferta('oferta.sin_publicar'));
  }

  /** Para la consola: el borrador y contra qué se compara. */
  async paraEditar(): Promise<{ borrador: Borrador; publicada: OfertaPublicada | null }> {
    const [borrador, publicada] = await Promise.all([
      this.ofertas.borrador(),
      this.ofertas.vigente(),
    ]);
    return { borrador, publicada };
  }
}
