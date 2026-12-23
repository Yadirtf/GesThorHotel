import {
  CODIGO_NUCLEO,
  type CodigoModulo,
  type Cotizacion,
  type CotizacionSede,
  type LineaCotizacion,
  type Modulo,
} from '@gesthor/catalogo';

import { textoDinero } from '@/compartido/ui/dinero-escrito';

const MILES = new Intl.NumberFormat('es-CO', { useGrouping: 'always' });
const LISTA = new Intl.ListFormat('es-CO');

export const FACTURA = 'facturacion-electronica';

/**
 * Tienen precio en el catálogo, pero la app aún no los trae: se dice en todas partes, para no vender lo que no hay.
 * Al entregar uno, se quita de aquí.
 */
export const EN_CAMINO: ReadonlySet<CodigoModulo> = new Set([FACTURA]);

/** «Núcleo» es palabra nuestra, no del hotel. */
export const nombreDeLinea = ({ modulo, nombre }: LineaCotizacion): string =>
  modulo === CODIGO_NUCLEO ? 'Lo que siempre va incluido' : nombre;

export const textoHabitaciones = (n: number): string =>
  n === 1 ? '1 habitación' : `${MILES.format(n)} habitaciones`;

/** Cómo salió el precio de una línea. */
export function explicarLinea(
  { base, modulo }: LineaCotizacion,
  { habitaciones }: CotizacionSede,
  { precio }: Modulo,
): string {
  if (base === 'fijo' || precio.forma === 'fijo') {
    const aviso = EN_CAMINO.has(modulo) ? 'En camino: todavía no se puede usar. ' : '';
    return `${aviso}Valor fijo por sede.`;
  }
  return base === 'minimo-por-sede'
    ? `${textoHabitaciones(habitaciones)}. Se aplica el mínimo por sede.`
    : `${textoHabitaciones(habitaciones)} × ${textoDinero(precio.porHabitacion)}`;
}

export const textoFaltan = (faltan: readonly number[], sedes: number): string => {
  if (sedes === 1) return 'Escribe tus habitaciones y verás el total.';
  const cuales = faltan.length > 4 ? null : LISTA.format(faltan.map(String));
  if (cuales === null) return `Faltan las habitaciones de ${faltan.length} sedes.`;
  return faltan.length === 1
    ? `Faltan las habitaciones de la sede ${cuales}.`
    : `Faltan las habitaciones de las sedes ${cuales}.`;
};

/** Más sedes que estas no se leen en un chat: se manda solo cuántas son. */
const SEDES_EN_MENSAJE = 10;

/** Lo que la persona manda por WhatsApp para no volver a contar su plan. */
export function resumenEscrito(cotizacion: Cotizacion): string {
  const { sedes, total, ivaConfirmado } = cotizacion;
  const detalle =
    sedes.length > SEDES_EN_MENSAJE
      ? `Son ${sedes.length} sedes con ${textoHabitaciones(sedes.reduce((n, s) => n + s.habitaciones, 0))} en total.`
      : sedes
          .map(({ numero, habitaciones, lineas }) => {
            const extras = lineas.filter((l) => l.modulo !== CODIGO_NUCLEO);
            const con = extras.map(
              (l) => `${l.nombre.toLowerCase()}${EN_CAMINO.has(l.modulo) ? ' (en camino)' : ''}`,
            );
            return `Sede ${numero}: ${textoHabitaciones(habitaciones)}${con.length > 0 ? `, con ${LISTA.format(con)}` : ''}.`;
          })
          .join(' ');
  const iva = ivaConfirmado ? 'con IVA' : 'con IVA por confirmar';
  return `Hola, armé este plan en GesThorHotel. ${detalle} Total de referencia: ${textoDinero(total).replace('\u00a0', ' ')} al mes, ${iva}.`;
}
