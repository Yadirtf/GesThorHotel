import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { correr } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar, revocar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import {
  alojada,
  anotado,
  deshacer,
  entraHoy,
  envejecerLlegada,
  FUGA_LLEGADAS,
  limpiarLlegadas,
  limpiasEnVenta,
  llegar,
  niega,
  pedido,
  sinFuga,
  sinLlegar,
  ver,
} from './apoyo-llegadas';
import { despedir, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Quién se aloja (#98, ADR-0015): de este hotel, con su permiso, y sin que su nombre ni su id salgan de más. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let [rosa, dueno]: Llamar[] = [];
let t: TipoSembrado;
let [ana, beto, retirado, ajeno]: string[] = [];

usarIpsDesde(29696);
beforeAll(async () => {
  await limpiarLlegadas();
  await limpiarHuespedes();
  dueno = await como('dueno');
  t = await limpiasEnVenta(dueno, 10);
  rosa = (await recepcionistas(1))[0]!.llamar;
  const leido = await ponerContacto('hotelA');
  const nuevo = async (nombres: string) =>
    (await registrar(rosa!, leido, { nombres, apellidos: 'Zzkinqui' })).huespedId;
  [ana, beto, retirado] = [await nuevo('Anaqx'), await nuevo('Betoqx'), await nuevo('Retiradoqx')];
  sinFuga(await revocar(rosa, retirado), 200, 'revocar');
  const enB = await como('recepcion', 'hotelB');
  ajeno = (await registrar(enB, await ponerContacto('hotelB'), { nombres: 'Ajenoqx' })).huespedId;
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
  await limpiarHuespedes();
});
const NOMBRES = /qx|Zzkinqui/;

describe('quién se puede alojar', () => {
  it('de otro hotel, inventado o que retiró su permiso: la misma respuesta, sin nombres', async () => {
    const id = await entraHoy(rosa!, t.tipoId, t.ids[0]!, ana);
    const intentar = async (llegadaId: string) => {
      for (const huespedId of [ajeno, randomUUID(), retirado]) {
        const r = await llegar(rosa!, id, pedido({ huespedId, llegadaId }));
        niega(r, 'reserva.huesped_no_disponible');
        expect(r.texto).not.toMatch(NOMBRES);
      }
    };
    await sinLlegar(() => intentar(randomUUID()));
    // Tampoco al completar a quien llegó sin dar sus datos.
    const llegadaId = await alojada(rosa!, id);
    await sinLlegar(() => intentar(llegadaId));
  });

  it('se completa una vez: ni se cambia por otro ni se borra', async () => {
    const id = await entraHoy(rosa!, t.tipoId, t.ids[1]!, ana);
    const llegadaId = await alojada(rosa!, id);
    // Alojado sin sus datos: no se dice el nombre de quien reservó.
    expect((await ver(rosa!, id)).json).toMatchObject({
      huespedId: null,
      reserva: { huesped: null },
    });
    const rs = await Promise.all(
      [ana, beto].map((huespedId) => llegar(rosa!, id, pedido({ llegadaId, huespedId }))),
    );
    expect(rs.map((r) => r.estado).sort()).toEqual([200, 409]);
    const quien = rs[0]!.estado === 200 ? ana : beto;
    await sinLlegar(async () => {
      for (const huespedId of [quien === ana ? beto : ana, null, ajeno])
        niega(await llegar(rosa!, id, pedido({ llegadaId, huespedId })), 'llegada.id_en_uso');
      sinFuga(await llegar(rosa!, id, pedido({ llegadaId, huespedId: quien })), 200, 'repetir');
    });
    expect((await anotado(id)).eventos).toHaveLength(2);
    sinFuga(await deshacer(rosa!, id, llegadaId), 200, 'deshacer');
    await sinLlegar(async () =>
      niega(await llegar(rosa!, id, pedido({ llegadaId, versionVista: 3 })), 'llegada.deshecha'),
    );
  });

  it('una terminada no recibe huésped, ni se deshace, ni con el dueño', async () => {
    const id = await entraHoy(rosa!, t.tipoId, t.ids[2]!);
    const llegadaId = await alojada(rosa!, id);
    await correr(id, -4, -1);
    // Anotada cuando llegó, no después de irse.
    await envejecerLlegada(llegadaId, 3 * 24 * 60);
    await sinLlegar(async () => {
      const r = await llegar(rosa!, id, pedido({ llegadaId, huespedId: ana }));
      niega(r, 'llegada.fuera_de_fechas');
      for (const llamar of [rosa!, dueno!])
        niega(await deshacer(llamar, id, llegadaId), 'reserva.ya_termino');
    });
  });
});

describe('fugas', () => {
  it('quien se alojó y retiró su permiso deja de verse al irse: ni nombre ni id', async () => {
    const id = await entraHoy(rosa!, t.tipoId, t.ids[3]!, ana);
    await alojada(rosa!, id, { huespedId: beto });
    const durante = await ver(rosa!, id);
    expect(durante.json).toMatchObject({
      huespedId: beto,
      reserva: { huesped: 'Betoqx Zzkinqui' },
    });
    // Se ve al que llegó y no a quien reservó.
    expect(durante.texto).not.toMatch(/Anaqx/);
    expect(durante.texto).not.toContain(ana);
    sinFuga(await revocar(rosa!, beto!), 200, 'revocar');
    expect((await ver(rosa!, id)).json).toMatchObject({ reserva: { huesped: 'Betoqx Zzkinqui' } });
    await correr(id, -3, -1);
    for (const ruta of [
      `${RESERVAS}/${id}/llegada`,
      `${RESERVAS}/${id}`,
      RESERVAS,
      `/api/v1/calendario?${new URLSearchParams({ desde: dia(-4) }).toString()}`,
    ]) {
      const r = await rosa!('GET', ruta);
      expect(r.estado, r.texto).toBe(200);
      expect(r.texto, ruta).toContain(id);
      for (const fuga of [/Betoqx/, beto!]) expect(r.texto, ruta).not.toMatch(fuga);
    }
    expect((await ver(rosa!, id)).json?.huespedId).toBeNull();
  });

  it('registrar y deshacer no devuelven ids de huésped, y nada queda en caché', async () => {
    const id = await entraHoy(rosa!, t.tipoId, t.ids[4]!, ana);
    const p = pedido({ huespedId: ana });
    const rs = [
      await ver(rosa!, id),
      await llegar(rosa!, id, p),
      await deshacer(rosa!, id, p.llegadaId),
    ];
    for (const r of rs) {
      sinFuga(r, 200, 'todas');
      expect(r.cabeceras['cache-control']).toBe('no-store');
    }
    for (const r of rs.slice(1)) expect(r.texto).not.toContain(ana);
  });

  it('la actividad y el registro no guardan nombres; lo ve el dueño y no recepción', async () => {
    const eventos = await consultar<{ tipo: string; todo: string; claves: string[] }>(
      `SELECT tipo, to_jsonb(o)::text AS todo, ARRAY(SELECT jsonb_object_keys(carga::jsonb) ORDER BY 1) AS claves
         FROM plataforma.outbox o WHERE empresa_id = $1 AND tipo LIKE 'reservas.%llegada%'`,
      [hotelA.empresaId],
    );
    expect(new Set(eventos.map((e) => e.tipo)).size).toBe(3);
    const PERMITIDAS =
      /^(reservaId|numero|llegadaId|huespedId|primeraNoche|yaEstaba|habitacion|motivo)$/;
    for (const e of eventos) {
      expect(e.todo).not.toMatch(NOMBRES);
      for (const clave of e.claves) expect(clave).toMatch(PERMITIDAS);
    }
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(NOMBRES);
    expect(registro).not.toMatch(FUGA_LLEGADAS);
    expect(registro).not.toContain(ana);
    const ruta = `/api/v1/auditoria?desde=${dia(-1)}&hasta=${dia(1)}`;
    sinFuga(await rosa!('GET', ruta), 403, 'recepción');
  });
});
