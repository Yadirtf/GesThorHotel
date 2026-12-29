import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { condiciones } from './apoyo-cambios';
import { conCompania, vaciarCompanias } from './apoyo-companias';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar, eventosDe, registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { entraHoy, limpiarLlegadas, limpias, limpiasEnVenta, niega } from './apoyo-llegadas';
import { despedir, type Empleado, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { precios, TARIFAS } from './apoyo-tarifas';
import {
  COMPLETA,
  FALLO_DEL_SERVIDOR,
  NADA,
  noRecibe,
  pedido,
  rastro,
  recibido,
  recibir,
  seguidos,
  sinRecibir,
} from './apoyo-sin-reserva';
import { usarIpsDesde } from './cliente';

/** Llegar sin reserva (#103): o queda vendida y entregada, o no queda nada, ni un número saltado. */
const { hotelA } = inject('entorno');
const playa = hotelA.sedeSinRol;
const marca = registroDesde().length;
let [dueno, luz]: Llamar[] = [];
let personal: Empleado[];
let turno = 0;
/** Entre varias cuentas: vender tiene tope por cada una. */
const rosa: Llamar = (...pedido) => personal[(turno += 1) % personal.length]!.llamar(...pedido);
let t: TipoSembrado;
let enPlaya: TipoSembrado;

usarIpsDesde(46080);
beforeAll(async () => {
  await limpiarLlegadas();
  await limpiarHuespedes();
  await vaciarCompanias();
  dueno = await como('dueno');
  t = await limpiasEnVenta(dueno, 12);
  enPlaya = await limpiasEnVenta(await como('dueno', 'hotelA', playa), 2);
  personal = await recepcionistas(4);
  luz = (await recepcionistas(1, 'hotelA', playa))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
  await limpiarHuespedes();
  await vaciarCompanias();
});

it('queda completa, con sus dos eventos y el check-in en la habitación elegida', async () => {
  const { p, r, numero } = await recibido(rosa, t.tipoId, t.ids[0]!);
  expect(numero).toBe(1001);
  expect(r.json).toMatchObject({
    ...{ total: '240000.00', cancelacion: null, cierre: null, huesped: null },
    llegada: { llegadaId: p.llegadaId },
  });
  expect(r.cabeceras['cache-control']).toBe('no-store');
  expect(await rastro(p.reservaId)).toEqual(COMPLETA);
  const [e] = await consultar<{ h: string }>(
    'SELECT habitacion_id AS h FROM estadias WHERE reserva_id = $1',
    [p.reservaId],
  );
  expect(e?.h).toBe(t.ids[0]);
  expect((await eventosDe(hotelA.empresaId, p.reservaId)).sort()).toEqual([
    ...['reservas.llegada-registrada', 'reservas.reserva-creada'],
  ]);
});

describe('todo o nada', () => {
  it('sucia, sin marcar, usada después o fuera de servicio', async () => {
    const id = t.ids[1]!;
    const nunca = await enVenta(dueno!, 1);
    await limpias([id], 'sucia');
    await sinRecibir(async () => {
      await noRecibe(rosa, pedido(t.tipoId, id), 'llegada.habitacion_no_lista');
      await noRecibe(rosa, pedido(nunca.tipoId, nunca.ids[0]!), 'llegada.habitacion_no_lista');
    });
    await limpias([id], 'fuera-de-servicio');
    await sinRecibir(async () => {
      await noRecibe(rosa, pedido(t.tipoId, id), 'reserva.habitacion_ocupada');
    });
    await limpias([id]);
  });

  it('vendida o apenas para mañana: no se cruza, y una noche sí cabe', async () => {
    const [hoy, manana] = [t.ids[2]!, t.ids[3]!];
    await entraHoy(rosa, t.tipoId, hoy);
    const noches = { entrada: dia(1), salida: dia(3) };
    await vendida(rosa, t.tipoId, { habitacionId: manana, ...noches });
    await sinRecibir(async () => {
      for (const id of [hoy, manana, t.ids[0]!])
        await noRecibe(rosa, pedido(t.tipoId, id), 'reserva.habitacion_ocupada');
    });
    await recibido(rosa, t.tipoId, manana, { salida: dia(1), totalVisto: '120000.00' });
  });

  it('con otro precio, otro plan o una empresa que no existe', async () => {
    const id = t.ids[4]!;
    const tarifa = (valor: string) =>
      dueno!('PATCH', TARIFAS, { precios: precios(t.tipoId, valor) });
    expect((await tarifa('130000')).estado).toBe(200);
    await sinRecibir(async () => {
      await noRecibe(rosa, pedido(t.tipoId, id), 'reserva.precio_cambio');
      const caro = { totalVisto: '260000.00' };
      const plan = { ...caro, planId: randomUUID() };
      await noRecibe(rosa, pedido(t.tipoId, id, plan), 'reserva.plan_no_disponible');
      const empresa = { ...caro, companiaId: randomUUID() };
      await noRecibe(rosa, pedido(t.tipoId, id, empresa), 'reserva.compania_no_disponible');
    });
    expect((await tarifa('120000')).estado).toBe(200);
  });

  it('un check-in que ya es de otra reserva, de esta sede o de otra del hotel', async () => {
    const { p: aqui } = await recibido(rosa, t.tipoId, t.ids[5]!);
    const { p: alla } = await recibido(luz!, enPlaya.tipoId, enPlaya.ids[0]!);
    await sinRecibir(async () => {
      for (const { llegadaId } of [aqui, alla])
        await noRecibe(rosa, pedido(t.tipoId, t.ids[6]!, { llegadaId }), 'llegada.id_en_uso');
    });
  });

  it('un id de reserva de otra sede no se toma, y el rechazo no dice de cuál es', async () => {
    const { p: alla } = await recibido(luz!, enPlaya.tipoId, enPlaya.ids[1]!);
    await sinRecibir(async () => {
      const r = await recibir(
        rosa,
        pedido(t.tipoId, t.ids[6]!, { reservaId: alla.reservaId, llegadaId: alla.llegadaId }),
      );
      niega(r, 'reserva.id_en_uso');
    });
  });

  it('el número que sigue es el que tocaba, y la política sin guardar tampoco queda', async () => {
    await seguidos(hotelA.sedeId);
    const { numero } = await recibido(rosa, t.tipoId, t.ids[6]!);
    await condiciones(dueno!, { diasCancelacionGratis: 3 });
    await limpias([t.ids[7]!], 'sucia');
    for (let i = 0; i < 3; i += 1)
      await noRecibe(rosa, pedido(t.tipoId, t.ids[7]!), 'llegada.habitacion_no_lista');
    expect((await vendida(rosa, t.tipoId)).numero).toBe(numero + 1);
    expect((await recibido(rosa, t.tipoId, t.ids[8]!)).numero).toBe(numero + 2);
    await seguidos(hotelA.sedeId);
  });
});

it('por una empresa y con huésped: el evento guarda ids, nunca nombres', async () => {
  const { companiaId } = await conCompania(await como('administrador'), {
    razonSocial: 'Zzagencia Qx',
  });
  const leido = await ponerContacto('hotelA');
  const { huespedId, documento } = await registrar(rosa, leido, { nombres: 'Zzana' });
  const { p, r } = await recibido(rosa, t.tipoId, t.ids[9]!, { huespedId });
  expect(r.json?.huesped).toMatch(/^Zzana/);
  expect(r.texto).not.toContain(huespedId);
  const con = pedido(t.tipoId, t.ids[10]!, { companiaId });
  expect((await recibir(rosa, con)).json).toMatchObject({ compania: 'Zzagencia Qx' });
  const eventos = await consultar<{ todo: string }>(
    `SELECT to_jsonb(o)::text AS todo FROM plataforma.outbox o WHERE carga->>'reservaId' = ANY($1)`,
    [[p.reservaId, con.reservaId]],
  );
  expect(eventos).toHaveLength(4);
  const datos = new RegExp(`Zzana|Zzagencia|${documento!.numero}`);
  expect(JSON.stringify(eventos)).not.toMatch(datos);
  expect(registroDesde(marca)).not.toMatch(datos);
  expect(await rastro(randomUUID())).toEqual(NADA);
  expect(registroDesde(marca)).not.toMatch(FALLO_DEL_SERVIDOR);
});
