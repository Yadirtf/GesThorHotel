import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  alojada,
  anotado,
  deshacer,
  entraHoy,
  FUGA_LLEGADAS,
  limpiarLlegadas,
  limpiasEnVenta,
  llegar,
  niega,
  pedido,
  sinFuga,
} from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Deshacer un check-in a la vez que otros lo deshacen, lo completan o hacen uno nuevo (#98). */
const marca = registroDesde().length;
let personal: Empleado[];
let t: TipoSembrado;
let turno = 0;

usarIpsDesde(30720);
beforeAll(async () => {
  await limpiarLlegadas();
  personal = await recepcionistas(12);
  t = await limpiasEnVenta(await como('dueno'), 2);
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
});
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
const lista = async (i: number) => ({ id: await entraHoy(alguien(), t.tipoId, t.ids[i]!) });

describe('deshacer a la vez', () => {
  it('deshacer doce veces: una sola vez; y contra completar al huésped no revive', async () => {
    const { id } = await lista(0);
    const llegadaId = await alojada(alguien(), id);
    const rs = await Promise.all([
      ...personal.map((e) => deshacer(e.llamar, id, llegadaId)),
      llegar(alguien(), id, pedido({ llegadaId, versionVista: 2 })),
    ]);
    const ultimo = rs.pop()!;
    expect(estados(rs)).toEqual({ 200: 12 });
    if (ultimo.estado !== 200) niega(ultimo, 'llegada.deshecha');
    const quedo = await anotado(id);
    expect(quedo).toMatchObject({
      vigente: null,
      version: 3,
      eventos: ['reservas.llegada-deshecha', 'reservas.llegada-registrada'],
    });
  });

  it('deshacer una mientras se registra otra: nunca se deshace la nueva', async () => {
    const { id } = await lista(1);
    let vieja = await alojada(alguien(), id);
    for (let i = 0; i < 6; i += 1) {
      const { version } = await anotado(id);
      const nueva = pedido({ versionVista: version + 1 });
      const [a, llego, b] = await Promise.all([
        deshacer(alguien(), id, vieja),
        esperar(i).then(() => llegar(alguien(), id, nueva)),
        esperar(i * 2).then(() => deshacer(alguien(), id, vieja)),
      ]);
      // Gana cualquiera de los dos: si la nueva entra antes que el otro, ese ya no encuentra la vieja.
      sinFuga(a.estado === 200 ? a : b, 200, 'deshacer');
      for (const r of [a, b]) if (r.estado !== 200) niega(r, 'llegada.no_registrada');
      if (llego.estado === 200) vieja = nueva.llegadaId;
      else {
        niega(llego, 'llegada.ya_registrada');
        vieja = await alojada(alguien(), id, { versionVista: version + 1 });
      }
      expect((await anotado(id)).vigente).toBe(vieja);
    }
  });
});

it('ninguna carrera dejó errores del servidor ni nombres de la base en el registro', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(/"level":(50|60)/);
  expect(registro).not.toMatch(FUGA_LLEGADAS);
});
