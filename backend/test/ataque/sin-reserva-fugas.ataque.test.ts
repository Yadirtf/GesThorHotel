import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { apartado } from './apoyo-bloqueos';
import { SEMBRAR_ESTADIA } from '../integracion/rls/sembrar-estadia';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { crear, pedidoGrupo, habitaciones } from './apoyo-grupos';
import { consultar, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar, revocar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import {
  alojada,
  entraHoy,
  FUGA_LLEGADAS,
  limpiarLlegadas,
  limpias,
  limpiasEnVenta,
  niega,
  sinFuga,
} from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  FALLO_DEL_SERVIDOR,
  NADA,
  noRecibe,
  ofrecidas,
  paraHoy,
  pedido,
  rastro,
  recibido,
  recibir,
  sinRecibir,
} from './apoyo-sin-reserva';
import { usarIpsDesde } from './cliente';

/** Lo que se ve al recibir a alguien sin reserva (#103): solo lo libre de su sede, y nada de otro huésped. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let t: TipoSembrado;
let [enPlaya, enB]: TipoSembrado[] = [];
let [ana, retirado, ajeno]: string[] = [];
let turno = 0;
const rosa: Llamar = (...p) => personal[(turno += 1) % personal.length]!.llamar(...p);
const NOMBRES = /qx|Zzkinqui/;

usarIpsDesde(47616);
beforeAll(async () => {
  await limpiarLlegadas();
  await limpiarHuespedes();
  dueno = await como('dueno');
  t = await limpiasEnVenta(dueno, 14);
  enPlaya = await limpiasEnVenta(await como('dueno', 'hotelA', hotelA.sedeSinRol), 2);
  enB = await limpiasEnVenta(await como('dueno', 'hotelB'), 2);
  personal = await recepcionistas(4);
  const leido = await ponerContacto('hotelA');
  const nuevo = async (nombres: string) =>
    (await registrar(rosa, leido, { nombres, apellidos: 'Zzkinqui' })).huespedId;
  [ana, retirado] = [await nuevo('Anaqx'), await nuevo('Retiradoqx')];
  sinFuga(await revocar(rosa, retirado), 200, 'revocar');
  const leidoB = await ponerContacto('hotelB');
  ajeno = (await registrar(await como('recepcion', 'hotelB'), leidoB, { nombres: 'Ajenoqx' }))
    .huespedId;
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
  await limpiarHuespedes();
});

describe('las libres', () => {
  it('solo de su sede y con seis datos: ni de quién era ni quién sale', async () => {
    await alojada(rosa, await entraHoy(rosa, t.tipoId, t.ids[0]!, ana), { huespedId: ana });
    const r = await paraHoy(rosa);
    sinFuga(r, 200, 'libres');
    expect(r.cabeceras['cache-control']).toBe('no-store');
    expect(Object.keys(r.json!)).toEqual(['habitaciones']);
    const ids = ofrecidas(r).map((h) => h.habitacionId);
    expect([...ids].sort()).toEqual(t.ids.slice(1).sort());
    for (const h of ofrecidas(r))
      expect(Object.keys(h).sort()).toEqual([
        'estado',
        'habitacionId',
        'lista',
        'numero',
        'porSalir',
        'tipoId',
      ]);
    for (const fuga of [ana!, ...enPlaya!.ids, ...enB!.ids, enPlaya!.tipoId, enB!.tipoId])
      expect(r.texto).not.toContain(fuga);
    expect(r.texto).not.toMatch(NOMBRES);
  });

  it('lista dice lo mismo que hace el check-in; apagadas, cerradas y apartadas no salen', async () => {
    const [sucia, usada, cerrada, apagada, manana] = t.ids.slice(1, 6) as [string, ...string[]];
    await limpias([sucia], 'sucia');
    await limpias([cerrada!], 'fuera-de-servicio');
    // Limpia de hace dos días y alguien durmió ahí después.
    await consultar(
      `WITH sin AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS rol)
       UPDATE estados_habitacion SET marcada_en = now() - interval '2 days'
        WHERE habitacion_id = $1 AND (SELECT rol FROM sin) = 'replica'`,
      [usada],
    );
    await consultar(SEMBRAR_ESTADIA, [hotelA.empresaId, usada, dia(-1), dia(0)]);
    await consultar(SEMBRAR_ESTADIA, [hotelA.empresaId, manana, dia(1), dia(2)]);
    expect((await dueno('POST', `${HABITACIONES}/${apagada}/desactivar`)).estado).toBe(204);
    const vistas = Object.fromEntries(
      ofrecidas(await paraHoy(rosa)).map((h) => [h.habitacionId, h.lista]),
    );
    expect(vistas).toMatchObject({ [sucia]: false, [usada!]: false, [t.ids[6]!]: true });
    for (const id of [cerrada!, apagada!, manana!]) expect(vistas).not.toHaveProperty(id);
    const unaNoche = ofrecidas(await paraHoy(rosa, { salida: dia(1) }));
    expect(unaNoche.map((h) => h.habitacionId)).toContain(manana);
    await sinRecibir(async () => {
      for (const id of [sucia, usada!])
        await noRecibe(rosa, pedido(t.tipoId, id), 'llegada.habitacion_no_lista');
      for (const id of [cerrada!, apagada!, manana!])
        await noRecibe(rosa, pedido(t.tipoId, id), 'reserva.habitacion_ocupada');
    });
    expect(ofrecidas(await paraHoy(rosa, { personas: '3' }))).toEqual([]);
  });

  it('las apartadas para un grupo no se ofrecen ni se entregan', async () => {
    const suyo = await limpiasEnVenta(dueno, 2);
    await apartado(dueno, suyo.tipoId, 2, {
      ...{ entrada: dia(0), salida: dia(2), hasta: dia(0) },
    });
    const vistas = ofrecidas(await paraHoy(rosa)).map((h) => h.habitacionId);
    for (const id of suyo.ids) {
      expect(vistas).not.toContain(id);
      await noRecibe(rosa, pedido(suyo.tipoId, id), 'reserva.habitacion_ocupada');
    }
  });
});

describe('el huésped', () => {
  it('de otro hotel, inventado o que retiró su permiso: la misma respuesta y nada guardado', () =>
    sinRecibir(async () => {
      const textos = [];
      for (const huespedId of [ajeno, randomUUID(), retirado]) {
        const p = pedido(t.tipoId, t.ids[7]!, { huespedId });
        const r = await noRecibe(rosa, p, 'reserva.huesped_no_disponible');
        expect(r.texto).not.toMatch(NOMBRES);
        textos.push(r.texto);
      }
      expect(new Set(textos).size).toBe(1);
    }));

  it('retirar el permiso a la vez: o llega con su nombre o no queda nada', async () => {
    const leido = await ponerContacto('hotelA');
    for (let i = 0; i < 5; i += 1) {
      const { huespedId } = await registrar(rosa, leido, { nombres: 'Carlaqx' });
      const p = pedido(t.tipoId, t.ids[8 + i]!, { huespedId });
      const [r, retira] = await Promise.all([
        esperar(i * 5).then(() => recibir(rosa, p)),
        revocar(rosa, huespedId),
      ]);
      sinFuga(retira, 200, 'retirar');
      if (r.estado !== 201) {
        niega(r, 'reserva.huesped_no_disponible');
        expect(await rastro(p.reservaId)).toEqual(NADA);
        continue;
      }
      // Ya estaba adentro: el reintento lo sigue recibiendo igual.
      sinFuga(await recibir(rosa, p), 201, 'reintento');
    }
  });

  it('una de un grupo no se repite por aquí', async () => {
    const suyo = await limpiasEnVenta(dueno, 2);
    const dos = habitaciones(suyo.tipoId, 2);
    const grupo = pedidoGrupo(dos, { entrada: dia(0), salida: dia(2) });
    sinFuga(await crear(rosa, grupo), 201, 'grupo');
    await sinRecibir(async () => {
      for (const { reservaId } of dos)
        for (const id of suyo.ids)
          niega(await recibir(rosa, pedido(suyo.tipoId, id, { reservaId })), 'reserva.id_en_uso');
    });
  });

  it('el registro no guarda su nombre ni su id, ni errores', async () => {
    await recibido(rosa, t.tipoId, t.ids[13]!, { huespedId: ana });
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(NOMBRES);
    expect(registro).not.toContain(ana);
    expect(registro).not.toMatch(FUGA_LLEGADAS);
    expect(registro).not.toMatch(FALLO_DEL_SERVIDOR);
  });
});
