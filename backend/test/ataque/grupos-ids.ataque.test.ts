import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import {
  crear,
  habitaciones,
  integros,
  niega,
  pedidoGrupo,
  sinFuga,
  sinVender,
} from './apoyo-grupos';
import {
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  revocar,
  sembrarFicha,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, enVenta, recepcionistas, RESERVAS, vendida } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Ids de otra sede o de otra empresa en el cuerpo de un grupo (#93). */
const { hotelA } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let centro: TipoSembrado;
let playa: TipoSembrado;
let ajeno: TipoSembrado;
let rosa: Llamar;
let marta: Llamar;
let enPlaya: Llamar;
let leidoA: Leido;
let leidoB: Leido;

usarIpsDesde(11520);
beforeAll(async () => {
  await limpiarHuespedes();
  await restaurarHoteles();
  leidoA = await ponerContacto('hotelA');
  leidoB = await ponerContacto('hotelB');
  centro = await enVenta(await como('dueno'), 12);
  playa = await enVenta(await como('dueno', 'hotelA', playaId), 6);
  ajeno = await enVenta(await como('dueno', 'hotelB'), 6);
  const personal = await recepcionistas(2);
  [rosa, marta] = personal.map((e) => e.llamar) as [Llamar, Llamar];
  enPlaya = (await recepcionistas(1, 'hotelA', playaId))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
  await limpiarHuespedes();
});

describe('ids ajenos en el cuerpo', () => {
  it('tipo de otra sede, de otra empresa, inventado o una habitación, solo o junto a uno bueno', () =>
    sinVender(async () => {
      for (const tipoId of [playa.tipoId, ajeno.tipoId, randomUUID(), centro.ids[0]!]) {
        const mezcla = [...habitaciones(centro.tipoId, 1), ...habitaciones(tipoId, 1)];
        niega(await crear(marta, pedidoGrupo(mezcla)), 409, 'disponibilidad.agotada', tipoId);
      }
    }));

  it('responsable de otra empresa, retirado, inventado o de otra cosa: el mismo 409', async () => {
    const enOtra = await sembrarFicha('hotelB', leidoB);
    const retirado = await sembrarFicha('hotelA', leidoA);
    sinFuga(await revocar(await como('dueno'), retirado.huespedId), 200, 'revocar');
    await sinVender(async () => {
      for (const responsableId of [
        enOtra.huespedId,
        retirado.huespedId,
        randomUUID(),
        hotelA.miembroId,
      ]) {
        const r = await crear(
          marta,
          pedidoGrupo(habitaciones(centro.tipoId, 2), { responsableId }),
        );
        niega(r, 409, 'reserva.huesped_no_disponible');
        expect(r.texto).not.toContain('Sembrada');
      }
    });
  });

  it('plan inventado o de otra empresa: 409 y no cobra otra cosa', () =>
    sinVender(async () => {
      for (const planId of [randomUUID(), ajeno.tipoId])
        niega(
          await crear(await como('dueno'), pedidoGrupo(habitaciones(centro.tipoId, 2), { planId })),
          409,
          'reserva.plan_no_disponible',
        );
    }));

  it('un reservaId de otra sede: 409, no abre el grupo ni vende las demás', async () => {
    const ya = await vendida(enPlaya, playa.tipoId, { entrada: dia(30), salida: dia(32) });
    await sinVender(async () => {
      const [a, b] = habitaciones(centro.tipoId, 2);
      const r = await crear(rosa, pedidoGrupo([a, { ...b, reservaId: ya.p.reservaId }]));
      niega(r, 409, 'reserva.id_en_uso');
    });
    expect((await enPlaya('GET', `${RESERVAS}/${ya.p.reservaId}`)).json).toEqual(ya.r.json);
  });
});

it('todo lo vendido quedó completo', integros);
