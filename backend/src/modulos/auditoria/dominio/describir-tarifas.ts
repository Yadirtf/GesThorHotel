import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import { cambiosDePrecio, preciosDeTemporada } from './cambios-de-precio';
import { diferencias } from './diferencias';
import { type Carga, objeto, texto } from './leer-carga';
import type { Detalle } from './movimiento';

type Describir = (carga: Carga, nombreDe: (id: unknown) => string | null) => Partial<Detalle>;

const NOCHES_TEMPORADA = ['desde', 'hasta', 'estanciaMinima'] as const;
const DATOS_TEMPORADA = ['nombre', ...NOCHES_TEMPORADA] as const;
const AJUSTES_PLAN = ['suplemento', 'descuento'] as const;

const temporada =
  (hecho: 'creada' | 'eliminada'): Describir =>
  (c, nombreDe) => ({
    referencia: texto(c.nombre),
    cambios: [
      ...(hecho === 'creada'
        ? diferencias(NOCHES_TEMPORADA, {}, c)
        : diferencias(NOCHES_TEMPORADA, c, {})),
      ...preciosDeTemporada(c.precios, nombreDe, hecho),
    ],
  });

/** Precios, temporadas (#71), planes (#79) y convenios (#92). */
export const DE_LAS_TARIFAS: Partial<Readonly<Record<TipoEvento, Describir>>> = {
  'tarifas.base-cambiada': (c, nombreDe) => ({ cambios: cambiosDePrecio(c.precios, nombreDe) }),
  'tarifas.temporada-creada': temporada('creada'),
  'tarifas.temporada-eliminada': temporada('eliminada'),
  'tarifas.temporada-actualizada': (c, nombreDe) => ({
    referencia: texto(objeto(c.nueva).nombre),
    cambios: [
      ...diferencias(DATOS_TEMPORADA, objeto(c.anterior), objeto(c.nueva)),
      ...cambiosDePrecio(c.precios, nombreDe),
    ],
  }),
  'tarifas.plan-creado': (c) => ({
    referencia: texto(c.nombre),
    cambios: [
      ...diferencias(AJUSTES_PLAN, {}, c),
      ...(c.noReembolsable === true ? diferencias(['noReembolsable'], {}, c) : []),
      ...(c.convenio === true ? diferencias(['soloConvenio'], {}, { soloConvenio: true }) : []),
    ],
  }),
  'tarifas.plan-actualizado': (c) => ({
    referencia: texto(c.nombre),
    cambios: diferencias(AJUSTES_PLAN, objeto(c.anterior), objeto(c.nueva)),
  }),
  'tarifas.plan-archivado': (c) => ({ referencia: texto(c.nombre) }),
  'tarifas.convenio-cambiado': (c, nombreDe) => ({
    referencia: nombreDe(c.companiaId),
    cambios: diferencias(['convenio'], { convenio: c.anterior }, { convenio: c.nueva }),
  }),
};
