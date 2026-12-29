import { Dinero, leerFecha } from '@gesthor/dominio';
import { expect, it } from 'vitest';

import { saleElMismoDia, siSeFueraHoy } from './salir-antes';

const f = (texto: string) => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error(texto);
  return fecha;
};
const pesos = (n: bigint) => Dinero.dePesos(n);
const noches = ['2026-12-20', '2026-12-21', '2026-12-22'].map((n, i) => ({
  fecha: f(n),
  precio: pesos(100_000n + BigInt(i)),
}));

it('paga las que durmió al precio de cada una, y lo que ya pagó puede quedar a su favor', () => {
  const alojamiento = pesos(300_003n);
  const cuenta = {
    ...{ noches, alojamiento, saldo: pesos(5_000n), siSeVaHoy: f('2026-12-21') },
    cuentas: [
      { numero: 1, saldo: pesos(0n) },
      { numero: 2, saldo: pesos(5_000n) },
    ],
    repartoHospedaje: [50, 50],
  };
  const queda = siSeFueraHoy(cuenta);
  expect(queda).toMatchObject({ quita: 2, quedan: 1 });
  expect(queda?.total.aTexto()).toBe('100000.00');
  expect(queda?.saldo.aTexto()).toBe('-195003.00');
  const suyos = queda?.cuentas.map(({ saldo }) => saldo) ?? [];
  expect(suyos.map((s) => s.esNegativo())).toEqual([true, true]);
  expect(suyos.reduce((a, b) => a.sumar(b), Dinero.cero()).aTexto()).toBe('-195003.00');
  expect(siSeFueraHoy({ ...cuenta, siSeVaHoy: null })).toBeNull();
});

it('el mismo día en que llegó, solo si le queda una noche', () => {
  const [hoy, manana] = [f('2026-12-20'), f('2026-12-21')];
  expect(saleElMismoDia({ siSeVaHoy: null, saleDesde: hoy }, manana, hoy)).toBe(true);
  expect(saleElMismoDia({ siSeVaHoy: manana, saleDesde: manana }, manana, hoy)).toBe(false);
  expect(saleElMismoDia({ siSeVaHoy: null, saleDesde: hoy }, hoy, hoy)).toBe(false);
});
