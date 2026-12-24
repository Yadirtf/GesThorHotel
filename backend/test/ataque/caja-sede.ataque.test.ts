import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { conCaja, cerrada, cerrar, mia, niega, sinFuga } from './apoyo-caja';
import { limpiarFolios } from './apoyo-folios';
import type { Llamar } from './apoyo-invitaciones';
import { como, SEDES } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Apagar una sede con una caja abierta dejaría dinero sin contar que ya nadie puede cerrar (#97). */
const { sedeSinRol: playa } = inject('entorno').hotelA;
let enCentro: Llamar;
let enPlaya: Llamar;

usarIpsDesde(28672);
beforeAll(async () => {
  await limpiarFolios();
  enCentro = await como('dueno');
  enPlaya = await como('dueno', 'hotelA', playa);
});
afterAll(limpiarFolios);

const apagar = (llamar: Llamar) => llamar('POST', `${SEDES}/${playa}/desactivar`);

it('ni desde ella ni desde otra se apaga con una caja abierta, y sigue activa', async () => {
  const id = await conCaja(enPlaya);
  for (const llamar of [enPlaya, enCentro]) {
    niega(await apagar(llamar), 409, 'sede.con_cajas_abiertas');
  }
  expect((await mia(enPlaya)).json?.abierta).toMatchObject({ id });
  expect(cerrada(await cerrar(enPlaya, id))).toBe(true);
  const r = await apagar(enCentro);
  // Cerrada la caja ya no es el motivo; si la apagó, se deja como estaba.
  expect(r.json?.codigo).not.toBe('sede.con_cajas_abiertas');
  if (r.estado === 204) {
    sinFuga(await mia(enPlaya), 403, 'inactiva');
    expect((await enCentro('POST', `${SEDES}/${playa}/reactivar`)).estado).toBe(204);
  }
});
