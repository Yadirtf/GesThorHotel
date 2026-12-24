import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { limpiar } from './apoyo-cambios';
import { crear, habitaciones, integros, pedidoGrupo, porTurnos } from './apoyo-grupos';
import { consultar, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como, SEDES } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Vender un grupo mientras alguien apaga la habitación o la sede (#93): se vende entero o no se vende. */
const { hotelA } = inject('entorno');
const playaId = hotelA.sedeSinRol;
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let enPlaya: Empleado[];
const quien = porTurnos(() => personal);
const dePlaya = porTurnos(() => enPlaya);

usarIpsDesde(11008);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  personal = await recepcionistas(20);
  enPlaya = await recepcionistas(3, 'hotelA', playaId);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const vendidasDe = async (tipoId: string): Promise<number> =>
  (await consultar('SELECT 1 FROM reservas WHERE tipo_id = $1', [tipoId])).length;
describe('vender mientras se apaga', () => {
  it('una habitación: nunca queda inactiva y vendida, ni el grupo a medias', async () => {
    for (let i = 0; i < 15; i += 1) {
      const { tipoId, ids } = await enVenta(dueno, 3);
      const [venta3, apagar] = await Promise.all([
        crear(quien(), pedidoGrupo(habitaciones(tipoId, 3))),
        esperar(i * 2).then(() => dueno('POST', `${HABITACIONES}/${ids[1]}/desactivar`)),
      ]);
      expect(
        [
          [201, 409],
          [409, 204],
        ],
        `${venta3.texto} ${apagar.texto}`,
      ).toContainEqual([venta3.estado, apagar.estado]);
      expect(await vendidasDe(tipoId)).toBe(venta3.estado === 201 ? 3 : 0);
    }
  });

  it('la sede: nunca queda inactiva y con noches vendidas', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { tipoId } = await enVenta(await como('dueno', 'hotelA', playaId), 2);
      const [venta2, apagar] = await Promise.all([
        crear(dePlaya(), pedidoGrupo(habitaciones(tipoId, 2))),
        esperar(i * 2).then(() => dueno('POST', `${SEDES}/${playaId}/desactivar`)),
      ]);
      const muestra = `${venta2.texto} ${apagar.texto}`;
      expect([201, 403, 409], muestra).toContain(venta2.estado);
      expect(apagar.estado, muestra).toBe(venta2.estado === 201 ? 409 : 204);
      expect(await vendidasDe(tipoId)).toBe(venta2.estado === 201 ? 2 : 0);
      await consultar("UPDATE sedes SET estado = 'activa' WHERE id = $1", [playaId]);
    }
  });
});

it('nada quedó a medias, cruzado ni errores del servidor', async () => {
  await integros();
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
