import type { Dinero } from '@gesthor/dominio';

import { textoDinero } from '@/compartido/ui/dinero-escrito';

import {
  cargosPorRepartir,
  iguales,
  partesDe,
  partesIguales,
  type Porcentajes,
  type RepartoDeCargo,
  type Subcuenta,
} from '../dominio/cuentas';
import type { Folio } from '../dominio/folio';

const LISTA = new Intl.ListFormat('es-CO');

/** Sin nombres a mano: quién la paga se sabrá al facturar (ADR-0028). */
export const nombreCuenta = (numero: number): string => `Cuenta ${numero}`;

const queLeTocan = (cargos: readonly RepartoDeCargo[], numero: number) =>
  cargos.filter((c) => (c.porcentajes[numero - 1] ?? 0) > 0);

/** «falta $ 24.000», «pagada», «en cero» si parte la debe la empresa, «$ 5.000 a favor» o «sin cargos». */
export function textoSuSaldo(
  { numero, saldo }: Subcuenta,
  cargos: readonly RepartoDeCargo[],
  conTraslado: boolean,
): string {
  if (saldo.esCero()) {
    if (queLeTocan(cargos, numero).length === 0) return 'sin cargos';
    return conTraslado ? 'en cero' : 'pagada';
  }
  return saldo.esNegativo()
    ? `${textoDinero(saldo.negar())} a favor`
    : `falta ${textoDinero(saldo)}`;
}
export const textoSaldos = (
  cuentas: readonly Subcuenta[],
  cargos: readonly RepartoDeCargo[],
  conTraslado: boolean,
): string =>
  `${LISTA.format(cuentas.map((c) => `${nombreCuenta(c.numero)}: ${textoSuSaldo(c, cargos, conTraslado)}`))}.`;

/** «Factura», «Facturas, una por cuenta» o «Facturas de la Cuenta 1 y la Cuenta 3». */
export function textoDeQueFacturas(numeros: readonly number[], cuentas: number): string {
  if (cuentas === 1) return 'Factura';
  if (numeros.length === cuentas) return 'Facturas, una por cuenta';
  const cuales = LISTA.format(numeros.map((n) => `la ${nombreCuenta(n)}`));
  return `${numeros.length === 1 ? 'Factura' : 'Facturas'} de ${cuales}`;
}

/** Para saber cuál es cuál sin nombrar a nadie: «Hospedaje y parte de los consumos». */
export function textoQuePaga(folio: Folio, numero: number): string | null {
  const suyos = queLeTocan(cargosPorRepartir(folio), numero);
  const enteros = (cargos: readonly RepartoDeCargo[]) =>
    cargos.every((c) => c.porcentajes[numero - 1] === 100);
  const hospedaje = suyos.filter((c) => c.consumoId === null);
  const consumos = suyos.filter((c) => c.consumoId !== null);
  const [entero, parte] = folio.penalidad
    ? ['cobro por cancelar', 'parte del cobro por cancelar']
    : ['hospedaje', 'parte del hospedaje'];
  const paga = [
    ...(hospedaje.length > 0 ? [enteros(hospedaje) ? entero : parte] : []),
    ...(consumos.length > 0 ? [enteros(consumos) ? 'consumos' : 'parte de los consumos'] : []),
  ].join(' y ');
  return paga ? paga.charAt(0).toUpperCase() + paga.slice(1) : null;
}

/** «La paga la Cuenta 2», o «Cuenta 1: $ 6.000 (50 %) y Cuenta 2: $ 6.000 (50 %)». */
export function textoQuienPaga(monto: Dinero, porcentajes: Porcentajes): string {
  const pagan = partesDe(monto, porcentajes).flatMap((parte, i) =>
    porcentajes[i] ? [{ numero: i + 1, parte, porcentaje: porcentajes[i] }] : [],
  );
  const [unica] = pagan;
  if (unica && pagan.length === 1) return `Paga la ${nombreCuenta(unica.numero)}`;
  // Entre tres son tercios exactos: decir 34 y 33 los haría parecer distintos.
  const tercios = iguales(porcentajes, partesIguales(3));
  return LISTA.format(
    pagan.map(
      (p) =>
        `${nombreCuenta(p.numero)}: ${textoDinero(p.parte)}${tercios ? '' : ` (${p.porcentaje} %)`}`,
    ),
  );
}
