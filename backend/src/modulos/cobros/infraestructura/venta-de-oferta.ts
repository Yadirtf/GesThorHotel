import { type Catalogo, type OfertaEscrita, leerOferta } from '@gesthor/catalogo';
import type { Resultado } from '@gesthor/dominio';
import type { Venta } from '../aplicacion/puertos/venta';

/** Lo que se usa de `ConsultarOferta`, del módulo de la oferta. */
interface OfertaPublica {
  vigente(): Promise<Resultado<OfertaEscrita & { readonly numero: number }, unknown>>;
}

/** Lo publicado en la consola (ADR-0020), leído con el catálogo de hoy. */
export class VentaDeOferta implements Venta {
  constructor(
    private readonly oferta: OfertaPublica,
    private readonly catalogo: () => Catalogo | undefined,
  ) {}

  async vigente(): ReturnType<Venta['vigente']> {
    const publicada = await this.oferta.vigente();
    const catalogo = this.catalogo();
    if (!publicada.ok || !catalogo) return null;
    const { numero, planes, sueltos } = publicada.valor;
    const leida = leerOferta(catalogo, { planes, sueltos });
    return leida.ok ? { numero, oferta: leida.valor } : null;
  }
}
