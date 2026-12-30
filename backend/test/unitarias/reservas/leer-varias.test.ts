import { expect, it } from 'vitest';
import { contextoDe } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ANA, quien, sedeEnMemoria, uuid } from './reservas-en-memoria';

/** Varias reservas de una vez, para quien ya sabe cuáles son. */
it('vienen en el orden pedido, sin las que no existen', async () => {
  const sede = sedeEnMemoria();
  for (const n of [1, 2]) {
    const r = await sede.crear.ejecutar(quien, {
      ...{ reservaId: uuid(n), tipoId: uuid(1), entrada: `2027-0${n}-10`, salida: `2027-0${n}-12` },
      ...{ personas: 2, huespedId: ANA, planId: null, companiaId: null, habitacionId: null },
      totalVisto: '360000.00',
    });
    expect(r.ok).toBe(true);
  }
  const contexto = contextoDe(quien);
  const leidas = await sede.ultimas.leer(contexto, [uuid(2), uuid(77), uuid(1)]);
  expect(leidas.map((r) => r.reservaId)).toEqual([uuid(2), uuid(1)]);
  expect(await sede.ultimas.leer(contexto, [])).toEqual([]);
});
