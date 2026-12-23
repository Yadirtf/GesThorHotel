import type {
  Catalogo,
  CodigoModulo,
  Cotizacion,
  CotizacionSede,
  LineaCotizacion,
  PlanOferta,
} from '@gesthor/catalogo';

import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { FaltaDeSedes } from '../dominio/sedes-del-plan';

const MILES = new Intl.NumberFormat('es-CO', { useGrouping: 'always' });
const LISTA = new Intl.ListFormat('es-CO');

export const FACTURA = 'facturacion-electronica';

/** Los nombres para leer de corrido; null si no hay ninguno. */
export const nombresDeModulos = (
  catalogo: Catalogo,
  codigos: readonly CodigoModulo[],
): string | null =>
  codigos.length === 0
    ? null
    : LISTA.format(codigos.map((c) => (catalogo.buscar(c)?.nombre ?? c).toLowerCase()));

export const textoHabitaciones = (n: number): string =>
  n === 1 ? '1 habitación' : `${MILES.format(n)} habitaciones`;

/** Cómo salió el precio de una línea. */
export function explicarLinea(
  { base }: LineaCotizacion,
  { habitaciones }: CotizacionSede,
  { precioHabitacion }: PlanOferta,
): string {
  if (base === 'fijo') return 'Valor fijo por sede.';
  return base === 'minimo-por-sede'
    ? `${textoHabitaciones(habitaciones)}. Se aplica el mínimo por sede.`
    : `${textoHabitaciones(habitaciones)} × ${textoDinero(precioHabitacion)}`;
}

export const textoFaltan = (
  faltan: readonly number[],
  sedes: number,
  nombres: readonly string[] | null,
): string => {
  if (sedes === 1) return 'Escribe tus habitaciones y verás el total.';
  if (faltan.length > 4) return `Faltan las habitaciones de ${faltan.length} sedes.`;
  if (nombres)
    return `Faltan las habitaciones de ${LISTA.format(faltan.map((n) => nombreDe(n, nombres)))}.`;
  const cuales = LISTA.format(faltan.map(String));
  return faltan.length === 1
    ? `Faltan las habitaciones de la sede ${cuales}.`
    : `Faltan las habitaciones de las sedes ${cuales}.`;
};

/** Cómo llamar a la sede de una fila, contando desde 1. */
export const nombreDe = (numero: number, nombres: readonly string[] | null): string =>
  nombres?.[numero - 1] ?? `Sede ${numero}`;

/** Qué falta de las sedes para poder pagar. */
export function textoFaltaDeSedes(falta: FaltaDeSedes): string {
  if (falta.tipo === 'elegir') return 'Elige la sede de cada fila para poder pagar.';
  const { plan, hotel } = falta;
  const activas = hotel === 1 ? '1 sede activa' : `${hotel} sedes activas`;
  if (plan > hotel) {
    return `Tu hotel tiene ${activas} y aquí hay ${plan}. Quita las que sobran o créalas en Sedes.`;
  }
  const agrega = hotel - plan === 1 ? 'Agrega la que falta' : 'Agrega las que faltan';
  return `Tu hotel tiene ${activas} y aquí hay ${plan}. ${agrega}: se paga por todas.`;
}

/** Más sedes que estas no se leen en un chat: se manda solo cuántas son. */
const SEDES_EN_MENSAJE = 10;

/** Lo que la persona manda por WhatsApp para no volver a contar su plan. */
export function resumenEscrito(cotizacion: Cotizacion, { nombre }: PlanOferta): string {
  const { sedes, total, ivaConfirmado } = cotizacion;
  const detalle =
    sedes.length > SEDES_EN_MENSAJE
      ? `Son ${sedes.length} sedes con ${textoHabitaciones(sedes.reduce((n, s) => n + s.habitaciones, 0))} en total.`
      : sedes
          .map(({ numero, habitaciones, lineas }) => {
            const extras = lineas.filter((l) => l.modulo !== null);
            const con = extras.map((l) => l.nombre.toLowerCase());
            return `Sede ${numero}: ${textoHabitaciones(habitaciones)}${con.length > 0 ? `, con ${LISTA.format(con)}` : ''}.`;
          })
          .join(' ');
  const iva = ivaConfirmado ? 'con IVA' : 'con IVA por confirmar';
  return `Hola, armé este plan en GesThorHotel: ${nombre}. ${detalle} Total: ${textoDinero(total).replace('\u00a0', ' ')} al mes, ${iva}.`;
}
