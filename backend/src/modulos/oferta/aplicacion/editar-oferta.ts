import {
  type Catalogo,
  escribirOferta,
  type FaltaParaPublicar,
  faltaParaPublicar,
  leerOferta,
} from '@gesthor/catalogo';
import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { SesionDeOperador } from '../../../compartido/aplicacion/puertos/verificador-operador';
import { type CodigoErrorOferta, type ErrorOferta, errorOferta } from '../dominio/errores-oferta';
import type { RepositorioOfertas } from './puertos/ofertas';

const FALTAS: Readonly<Record<FaltaParaPublicar, CodigoErrorOferta>> = {
  'sin-planes': 'oferta.sin_planes',
  'ninguno-disponible': 'oferta.ninguno_disponible',
  'recomendado-en-camino': 'oferta.recomendado_en_camino',
};

/** El borrador se guarda entero y se publica entero (ADR-0020): nunca queda a la vista un cambio a medias. */
export class EditarOferta {
  constructor(
    private readonly ofertas: RepositorioOfertas,
    private readonly catalogo: Catalogo,
  ) {}

  /** `oferta` llega sin confianza. Devuelve la revisión nueva. */
  async guardar(
    sesion: SesionDeOperador,
    revision: number,
    oferta: unknown,
  ): Promise<Resultado<number, ErrorOferta>> {
    const leida = leerOferta(this.catalogo, oferta);
    if (!leida.ok) return fallo(errorOferta('oferta.invalida', leida.error));
    const nueva = await this.ofertas.guardar(sesion, revision, escribirOferta(leida.valor));
    return nueva === null ? fallo(errorOferta('oferta.borrador_cambio')) : exito(nueva);
  }

  /** Publica la revisión que se revisó en pantalla, no la que haya ahora. */
  async publicar(
    sesion: SesionDeOperador,
    revision: number,
  ): Promise<Resultado<number, ErrorOferta>> {
    const borrador = await this.ofertas.borrador();
    if (borrador.revision !== revision) return fallo(errorOferta('oferta.borrador_cambio'));
    // Se guardó válido, pero el catálogo pudo cambiar desde entonces.
    const leida = leerOferta(this.catalogo, borrador);
    if (!leida.ok) return fallo(errorOferta('oferta.invalida', leida.error));
    const falta = faltaParaPublicar(leida.valor);
    if (falta !== null) return fallo(errorOferta(FALTAS[falta]));
    const numero = await this.ofertas.publicar(sesion, revision);
    return numero === null ? fallo(errorOferta('oferta.borrador_cambio')) : exito(numero);
  }
}
