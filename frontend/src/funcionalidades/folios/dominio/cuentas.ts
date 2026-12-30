import { Dinero, repartirPorcentajes } from '@gesthor/dominio';

import type { Folio, Movimiento } from './folio';

/** En cuántas se puede dividir la cuenta de una reserva. */
export const MAX_CUENTAS = 5;

/** Lo que le toca a una de las cuentas en que se dividió la reserva (#96). La 1 es la de siempre. */
export interface Subcuenta {
  readonly numero: number;
  /** Negativo: a su favor. */
  readonly saldo: Dinero;
}
/** Una de las cuentas, con lo que se sabe de su factura (#107). */
export interface CuentaDelFolio extends Subcuenta {
  /** Hay una por hacer, y se hace fuera de esta app: todavía no las emite. */
  readonly facturaAfuera: boolean;
}
/** Qué porcentaje paga cada cuenta, desde la 1. Suman 100. */
export type Porcentajes = readonly number[];
/** null: el hospedaje, o el cobro por cancelar. */
export interface RepartoDeCargo {
  readonly consumoId: string | null;
  readonly porcentajes: Porcentajes;
}
export interface PedidoDeReparto {
  /** Solo de la app: dice de qué envío se trata. Repetirlo no cambia nada, así que la API no lo pide. */
  readonly movimientoId: string;
  readonly reservaId: string;
  /** Si otra persona repartió después, no se guarda. */
  readonly versionVista: number;
  readonly cargos: readonly RepartoDeCargo[];
}

export const estaDividida = ({ cuentas }: Pick<Folio, 'cuentas'>): boolean => cuentas.length > 1;

/** Las cuentas cuya factura hay que hacer afuera. */
export const conFacturaAfuera = ({ cuentas }: Pick<Folio, 'cuentas'>): readonly number[] =>
  cuentas.filter((c) => c.facturaAfuera).map((c) => c.numero);

/** La cuenta como la ve quien paga una sola de sus partes. */
export const soloDe = (folio: Folio, numero: number): Folio => {
  const suya = folio.cuentas.filter((c) => c.numero === numero);
  return { ...folio, cuentas: suya, saldo: suya[0]?.saldo ?? Dinero.cero() };
};

const PRIMERA: Porcentajes = [100];
export const iguales = (unos: Porcentajes, otros: Porcentajes): boolean =>
  Array.from({ length: MAX_CUENTAS }, (_, i) => (unos[i] ?? 0) === (otros[i] ?? 0)).every(Boolean);

/** Lo que se cobra y se puede repartir: lo anulado, no. */
export function cargosPorRepartir({
  alojamiento,
  penalidad,
  repartoHospedaje,
  movimientos,
}: Folio): readonly (RepartoDeCargo & { readonly monto: Dinero })[] {
  const hospedaje = penalidad ?? alojamiento;
  return [
    ...(hospedaje.esCero()
      ? []
      : [{ consumoId: null, monto: hospedaje, porcentajes: repartoHospedaje }]),
    ...movimientos
      .filter((m) => m.tipo === 'consumo' && !m.anulado)
      .map((m) => ({ consumoId: m.id, monto: m.monto, porcentajes: m.porcentajes ?? PRIMERA })),
  ];
}

/** «En 3 partes»: 34, 33 y 33. */
export const partesIguales = (cuentas: number): Porcentajes =>
  Array.from({ length: cuentas }, (_, i) =>
    i < 100 % cuentas ? Math.floor(100 / cuentas) + 1 : Math.floor(100 / cuentas),
  );
export const todoEn = (numero: number): Porcentajes =>
  Array.from({ length: numero }, (_, i) => (i + 1 === numero ? 100 : 0));

/** Cuánto le toca de un cargo a cada cuenta. Las sumas de verdad las hace la API, igual que aquí. */
export const partesDe = (monto: Dinero, porcentajes: Porcentajes): readonly Dinero[] =>
  repartirPorcentajes(monto, porcentajes);

/** Cómo quedaría el saldo de cada cuenta. */
export function saldosCon(folio: Folio, cargos: readonly RepartoDeCargo[]): readonly Subcuenta[] {
  const nuevos = new Map(cargos.map((c) => [c.consumoId, c.porcentajes]));
  return Array.from({ length: MAX_CUENTAS }, (_, i) => {
    const antes = folio.cuentas[i]?.saldo ?? Dinero.cero();
    const saldo = cargosPorRepartir(folio).reduce((suma, { consumoId, monto, porcentajes }) => {
      const nuevo = partesDe(monto, nuevos.get(consumoId) ?? porcentajes)[i] ?? Dinero.cero();
      return suma.sumar(nuevo).restar(partesDe(monto, porcentajes)[i] ?? Dinero.cero());
    }, antes);
    return { numero: i + 1, saldo };
  });
}

/** El hospedaje en una cuenta y los consumos en otra. */
export const hospedajeAparte = (
  folio: Folio,
  /** El hospedaje va en la 1: los consumos, en la 2. */
  invertida: boolean,
): readonly RepartoDeCargo[] =>
  cargosPorRepartir(folio).map(({ consumoId }) => ({
    consumoId,
    porcentajes: todoEn((consumoId === null) === invertida ? 1 : 2),
  }));

/** Lo normal es el hospedaje en la 2; si la 1 ya recibió un anticipo mayor que los consumos, se queda en ella. */
export const convieneInvertir = (folio: Folio): boolean => {
  const [normal, invertida] = [false, true].map(
    (cual) => quedanAFavor(folio, saldosCon(folio, hospedajeAparte(folio, cual))).length > 0,
  );
  return normal === true && invertida === false;
};

/** Con menos cuentas, lo que iba por partes iguales sigue así, y lo de las que sobran vuelve a la 1. */
export function recortar(porcentajes: Porcentajes, antes: number, cuantas: number): Porcentajes {
  if (iguales(porcentajes, partesIguales(antes))) return partesIguales(cuantas);
  return porcentajes.slice(cuantas).some((p) => p > 0) ? todoEn(1) : porcentajes.slice(0, cuantas);
}

/** Lo escrito en la cuenta `i` manda: si no caben, bajan las otras, y así suman 100 o menos. */
export function escribirParte(escritos: readonly string[], i: number, texto: string) {
  const cifras = texto.replace(/\D/g, '');
  const parte = Math.min(Number(cifras), 100);
  let libre = 100 - parte;
  return escritos.map((escrito, j) => {
    if (j === i) return cifras === '' ? '' : String(parte);
    const cabe = Math.min(Number(escrito), libre);
    libre -= cabe;
    return escrito === '' ? '' : String(cabe);
  });
}

/** Cómo quedarían si ese renglón no contara. */
export function saldosSin(
  { cuentas }: Folio,
  { tipo, monto, cuenta, porcentajes }: Movimiento,
): readonly Subcuenta[] {
  const partes = tipo === 'consumo' ? partesDe(monto, porcentajes ?? PRIMERA) : [];
  return cuentas.map(({ numero, saldo }) => ({
    numero,
    saldo:
      tipo === 'consumo'
        ? saldo.restar(partes[numero - 1] ?? Dinero.cero())
        : numero !== (cuenta ?? 1)
          ? saldo
          : tipo === 'pago'
            ? saldo.sumar(monto)
            : saldo.restar(monto),
  }));
}

/** Las que quedarían con más pagado que cargado, y peor que hoy. */
export const quedanAFavor = (
  { cuentas }: Folio,
  despues: readonly Subcuenta[],
): readonly Subcuenta[] =>
  despues.filter(
    ({ saldo }, i) => saldo.esNegativo() && (cuentas[i]?.saldo ?? Dinero.cero()).esMayorQue(saldo),
  );

/** Ya está como se pidió: quedó, aunque se haya perdido la respuesta. */
export function repartidoEn(folio: Folio, { versionVista, cargos }: PedidoDeReparto): boolean {
  const hoy = new Map(cargosPorRepartir(folio).map((c) => [c.consumoId, c.porcentajes]));
  return (
    folio.versionReparto > versionVista &&
    cargos.every(({ consumoId, porcentajes }) =>
      iguales(hoy.get(consumoId) ?? porcentajes, porcentajes),
    )
  );
}
