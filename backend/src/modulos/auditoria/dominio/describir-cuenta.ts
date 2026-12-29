import { diferencias } from './diferencias';
import { type Carga, objeto, texto, valorSimple } from './leer-carga';
import type { CampoCambiado } from './movimiento';

export const reserva = (c: Carga) => ({
  referencia: valorSimple(c.numero),
  huespedId: texto(c.huespedId),
});
/** Por un grupo responde un huésped o una empresa: a ella se la nombra como un dato más (#246). */
export const grupo = (c: Carga, nombreDe: (id: unknown) => string | null) => ({
  referencia: valorSimple(c.numero),
  huespedId: texto(c.responsableId),
  cambios: diferencias(
    ['compania', 'habitaciones', 'entrada', 'salida', 'total'],
    {},
    {
      ...c,
      compania: nombreDe(c.companiaId),
    },
  ),
});
/** Lo que se aparta para un grupo y hasta cuándo (#93). */
export const DE_LO_APARTADO = {
  'reservas.habitaciones-apartadas': (c: Carga, nombreDe: (id: unknown) => string | null) => ({
    ...grupo(c, nombreDe),
    cambios: [
      ...grupo(c, nombreDe).cambios,
      ...diferencias(['apartadasHasta'], {}, { apartadasHasta: c.hasta }),
    ],
  }),
  'reservas.apartadas-prorrogadas': (c: Carga) => ({
    referencia: valorSimple(c.numero),
    cambios: diferencias(
      ['apartadasHasta'],
      { apartadasHasta: c.anterior },
      { apartadasHasta: c.nueva },
    ),
  }),
  'reservas.apartadas-liberadas': (c: Carga) => ({
    referencia: valorSimple(c.numero),
    cambios: diferencias(['habitaciones'], {}, c),
  }),
};
export const reservaCancelada = (c: Carga) => ({
  ...reserva(c),
  cambios: diferencias(['penalidad', 'penalidadPerdonada'], {}, c),
});
/** Lo anulado va en «antes»: ya no cuenta. */
const anulacion =
  (...datos: readonly CampoCambiado[]) =>
  (c: Carga) => ({
    ...reserva(c),
    cambios: [...diferencias(datos, c, {}), ...diferencias(['motivoAnulacion'], {}, c)],
  });

/** Solo se dice cuál si la reserva se dividió: la 1 es la de siempre. */
const conCuenta = (c: Carga): Carga => ({ ...c, cuenta: c.cuenta === 1 ? null : c.cuenta });
/** «100-0-0»: el porcentaje de cada cuenta, sin las que no pagan al final. */
const partes = (valor: unknown): string | null =>
  Array.isArray(valor) ? valor.join('-').replace(/(-0)+$/, '') : null;

/** Un pago o una devolución (#236): lo que valió, cómo y de qué cuenta. */
const pago = (c: Carga) => ({
  ...reserva(c),
  cambios: diferencias(['pago', 'medio', 'cuenta'], {}, conCuenta(c)),
});
const pagoAnulado = (c: Carga) => anulacion('pago', 'medio', 'cuenta')(conCuenta(c));

type NombreDe = (id: unknown) => string | null;
const conEmpresa = (c: Carga, nombreDe: NombreDe): Carga => ({
  ...conCuenta(c),
  empresa: nombreDe(c.companiaId),
});

/** Lo que pasa en la cuenta de una reserva (#86, #87, #236). */
export const DE_LA_CUENTA = {
  'folios.consumo-cargado': (c: Carga) => ({
    ...reserva(c),
    cambios: diferencias(['consumo'], {}, c),
  }),
  'folios.pago-registrado': pago,
  'folios.devolucion-registrada': pago,
  'folios.consumo-anulado': (c: Carga) => anulacion('consumo', 'cuenta')(conCuenta(c)),
  'folios.pago-anulado': pagoAnulado,
  'folios.devolucion-anulada': pagoAnulado,
  /** Lo que pasó a deber una empresa (#101). Lo deshecho va en «antes»: ya no lo debe. */
  'folios.saldo-trasladado': (c: Carga, nombreDe: NombreDe) => ({
    ...reserva(c),
    cambios: diferencias(['empresa', 'trasladado', 'cuenta'], {}, conEmpresa(c, nombreDe)),
  }),
  'folios.traslado-deshecho': (c: Carga, nombreDe: NombreDe) => ({
    ...reserva(c),
    cambios: [
      ...diferencias(['empresa', 'trasladado', 'cuenta'], conEmpresa(c, nombreDe), {}),
      ...diferencias(['motivoTraslado'], {}, c),
    ],
  }),
  /** El check-out y deshacerlo (#102). */
  'folios.estadia-cerrada': (c: Carga) => ({
    ...reserva(c),
    cambios: diferencias(['habitacion'], {}, c),
  }),
  'folios.salida-deshecha': (c: Carga) => ({
    ...reserva(c),
    cambios: diferencias(['motivoDeshacer'], {}, { motivoDeshacer: c.motivo }),
  }),
  /** Se fue antes: hasta cuándo se queda y cuánto baja el hospedaje. */
  'folios.salida-anticipada': (c: Carga) => ({
    ...reserva(c),
    cambios: diferencias(['salida', 'total'], objeto(c.anterior), objeto(c.nueva)),
  }),
  /** En cuántas quedó, cómo se reparte el hospedaje y cuántos consumos cambiaron (#96). */
  'folios.cuenta-repartida': (c: Carga) => {
    const hospedaje = objeto(c.hospedaje);
    return {
      ...reserva(c),
      cambios: diferencias(
        ['cuentas', 'pagaHospedaje', 'consumosRepartidos'],
        { cuentas: c.cuentasAntes, pagaHospedaje: partes(hospedaje.antes) },
        {
          ...{ cuentas: c.cuentas, pagaHospedaje: partes(hospedaje.ahora) },
          consumosRepartidos: c.consumos === 0 ? null : c.consumos,
        },
      ),
    };
  },
};

/** Lo que entrega o retiene una empresa (#101). Lo anulado va en «antes»: ya no cuenta. */
const DATOS_PAGADO = ['pago', 'medio', 'retencion'] as const;
const loPagado = (c: Carga, nombreDe: NombreDe) => ({
  referencia: nombreDe(c.companiaId),
  cambios: diferencias(DATOS_PAGADO, {}, c),
});
const loPagadoAnulado = (c: Carga, nombreDe: NombreDe) => ({
  referencia: nombreDe(c.companiaId),
  cambios: [...diferencias(DATOS_PAGADO, c, {}), ...diferencias(['motivoAnulacion'], {}, c)],
});
export const DE_LO_QUE_PAGAN = {
  'folios.pago-de-empresa-registrado': loPagado,
  'folios.pago-de-empresa-anulado': loPagadoAnulado,
  'folios.retencion-registrada': loPagado,
  'folios.retencion-anulada': loPagadoAnulado,
};
