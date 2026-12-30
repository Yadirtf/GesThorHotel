import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import {
  cancelada,
  cerrador,
  cerrados,
  cerrar,
  conPlazo,
  noche,
  vendidaAntes,
  ver,
} from './apoyo-cierre';
import { codigo, hotelNuevo, s } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { cancelar, hotel, tipoCon } from './apoyo-reservas';

const [ANTIER, AYER] = [noche(-2), noche(-1)];
const vaciar = () =>
  s.admin.pool.query('DELETE FROM cierres_dia WHERE empresa_id = $1', [hotel.empresaId]);
const eventos = () =>
  filas<{ carga: Record<string, unknown> }>(
    "SELECT carga FROM plataforma.outbox WHERE empresa_id = $1 AND tipo = 'cierre.dia-cerrado' ORDER BY ocurrido_en",
    [hotel.empresaId],
  );
/** El último cerrado fue ese: lo demás está por cerrar. */
const cerradoHasta = (fecha: string, en: Solicitante = hotel.centro) =>
  s.admin.pool.query(
    'INSERT INTO cierres_dia (empresa_id, sede_id, fecha, habitaciones) VALUES ($1, $2, $3, 1)',
    [en.empresaId, en.acceso.sedeActivaId, fecha],
  );

beforeEach(async () => {
  await vaciar();
});

describe('los días se cierran en orden', () => {
  it('quien nunca ha cerrado empieza por la última noche, y después queda al día', async () => {
    const antes = await ver();
    expect(antes).toMatchObject({ ultimoCerrado: null, porCerrar: { desde: AYER, hasta: AYER } });
    expect(await cerrar(AYER)).toBe('ok');
    expect(await ver()).toMatchObject({ ultimoCerrado: AYER, porCerrar: null });
    expect(await cerrar(noche(0))).toBe('cierre.nada_por_cerrar');
    expect(await cerrados()).toEqual([AYER]);
  });

  it('varios juntos, sin saltos y con las habitaciones activas de ahora', async () => {
    await cerradoHasta(noche(-6));
    const { ids } = await tipoCon(3);
    expect(ids).toHaveLength(3);
    expect(await cerrar(noche(-4), AYER)).toBe('cierre.cambio');
    expect(await cerrar(noche(-5), ANTIER)).toBe('ok');
    expect(await cerrados()).toHaveLength(5);
    const [{ n } = { n: 0 }] = await filas<{ n: number }>(
      "SELECT count(*)::int AS n FROM habitaciones WHERE sede_id = $1 AND estado = 'activa'",
      [hotel.centro.acceso.sedeActivaId],
    );
    expect(
      await filas(
        'SELECT DISTINCT habitaciones FROM cierres_dia WHERE sede_id = $1 AND fecha > $2',
        [hotel.centro.acceso.sedeActivaId, noche(-6)],
      ),
    ).toEqual([{ habitaciones: n }]);
    expect((await ver()).porCerrar).toEqual({ desde: AYER, hasta: AYER });
  });

  it('con más de un año atrasado, un año por vez', async () => {
    await cerradoHasta(noche(-401));
    expect((await ver()).porCerrar).toEqual({ desde: noche(-400), hasta: noche(-35) });
    expect(await cerrar(noche(-400), noche(-34))).toBe('cierre.cambio');
    expect(await cerrar(noche(-400), noche(-35))).toBe('ok');
    expect(await cerrar(noche(-34), AYER)).toBe('ok');
    expect(await cerrados()).toHaveLength(401);
  });

  it('repetir no cambia nada, y dos a la vez dejan un solo cierre y un solo hecho', async () => {
    const previos = (await eventos()).length;
    const resultados = await Promise.all(
      [cerrador(), cerrador(), cerrador()].map((quien) =>
        cerrar(AYER, AYER, [], hotel.centro, quien),
      ),
    );
    expect(resultados).toEqual(['ok', 'ok', 'ok']);
    expect(await cerrados()).toEqual([AYER]);
    expect(await eventos()).toHaveLength(previos + 1);
  });

  it('cada sede lleva los suyos', async () => {
    expect(await cerrar(AYER, AYER, [], hotel.playa)).toBe('ok');
    expect((await ver()).ultimoCerrado).toBeNull();
    const otro = await hotelNuevo();
    expect((await ver(otro.centro)).ultimoCerrado).toBeNull();
  });
});

it.each([
  ['la noche que corre', AYER, noche(0)],
  ['un salto', noche(-4), ANTIER],
  ['uno anterior al último', ANTIER, noche(-3)],
])('por SQL directo tampoco se cierra %s', async (_, ultimo, fecha) => {
  await cerradoHasta(ultimo);
  await expect(cerradoHasta(fecha)).rejects.toMatchObject({ code: '23514' });
  expect(await cerrados()).toEqual([ultimo]);
});

describe('lo que quedó sin resolver', () => {
  it('muestra a quien no llegó, con su cobro y hasta cuándo; marcarlo suelta sus noches', async () => {
    const { ids } = await tipoCon(3);
    const [vence, tarde, vieja] = [
      await vendidaAntes(ids[0]!, noche(-3), noche(1)),
      await vendidaAntes(ids[1]!, AYER, noche(1)),
      await vendidaAntes(ids[2]!, noche(-9), noche(1)),
    ];
    await conPlazo(1);
    await cerradoHasta(noche(-4));
    const { llegadas } = await ver();
    const suyas = llegadas.primeras.filter((l) => [vence, tarde, vieja].includes(l.reservaId));
    expect(suyas.map((l) => l.reservaId)).toEqual([vence, tarde, vieja]);
    // Pasaron más de siete días: que no llegó ya no se marca, pero todavía se puede anotar que sí.
    expect(suyas[2]?.noLlego).toBeNull();
    expect(suyas[0]).toMatchObject({ noLlego: { hastaCuando: noche(4) }, conSenales: false });
    expect(suyas[0]?.noLlego?.penalidad.aTexto()).toBe('80000.00');

    const marca = { reservaId: vence, penalidadVista: '80000.00' };
    // Entró después del último día que se cierra.
    const aun = { reservaId: tarde, penalidadVista: '40000.00' };
    expect(await cerrar(noche(-3), ANTIER, [marca, aun])).toBe('cierre.cambio');
    expect(await cancelada(vence)).toBeUndefined();
    expect(await cerrar(noche(-3), ANTIER, [{ ...marca, penalidadVista: '0.00' }])).toBe(
      'cierre.cambio',
    );
    expect(await cerrados()).toEqual([noche(-4)]);

    expect(await cerrar(noche(-3), ANTIER, [marca])).toBe('ok');
    expect(await cancelada(vence)).toEqual({ motivo: 'no-show', penalidad: '80000.00' });
    const [hecho] = (await eventos()).slice(-1);
    expect(hecho?.carga).toMatchObject({ desde: noche(-3), hasta: ANTIER });
    // Repetido con lo mismo, bien; con otra marca que no se aplicó, se dice.
    expect(await cerrar(noche(-3), ANTIER, [marca])).toBe('ok');
    expect(await cerrar(noche(-3), ANTIER, [marca, aun])).toBe('cierre.ya_cerrado');
    await conPlazo(null);
  });

  it('la que otra persona ya marcó no estorba; la que se canceló por otra cosa, sí', async () => {
    const { ids } = await tipoCon(2);
    const [marcada, porElHotel] = [
      await vendidaAntes(ids[0]!, AYER, noche(1)),
      await vendidaAntes(ids[1]!, AYER, noche(1)),
    ];
    const pedir = (reservaId: string, motivo: 'no-show' | 'hotel') =>
      cancelar.ejecutar(hotel.centro, { reservaId, motivo, penalidadVista: '0.00' });
    // Entre las 12 y las 5 a. m. la noche que terminó fue antier: aquí «hotel» ya no se puede.
    expect(codigo(await pedir(marcada, 'no-show'))).toBe('ok');
    const m = (reservaId: string) => ({ reservaId, penalidadVista: '0.00' });
    if (codigo(await pedir(porElHotel, 'hotel')) === 'ok') {
      expect(await cerrar(AYER, AYER, [m(porElHotel)])).toBe('cierre.cambio');
    }
    expect(await cerrar(AYER, AYER, [m(randomUUID())])).toBe('cierre.cambio');
    expect(await cerrar(AYER, AYER, [m(marcada)])).toBe('ok');
  });

  it('una caja de antes de terminar la noche se dice; la de después no', async () => {
    const en = hotel.playa;
    const abrir = (cuando: string) =>
      s.admin.pool.query(
        `INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, base, abierto_en)
         VALUES ($1, $2, gen_random_uuid(), $4, 0, ($3::text || ' America/Bogota')::timestamptz)`,
        [en.empresaId, en.acceso.sedeActivaId, cuando, en.cuentaId],
      );
    await abrir(`${noche(0)} 05:00`);
    expect((await ver(en)).cajas.cuantas).toBe(0);
    await s.admin.pool.query('DELETE FROM turnos_caja WHERE sede_id = $1', [
      en.acceso.sedeActivaId,
    ]);
    await abrir(`${noche(0)} 04:59`);
    expect((await ver(en)).cajas).toMatchObject({ cuantas: 1, primeras: [{ persona: null }] });
    expect(await cerrar(AYER, AYER, [], en)).toBe('ok');
  });
});
