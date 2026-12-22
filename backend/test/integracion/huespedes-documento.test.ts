import { beforeAll, describe, expect, it } from 'vitest';
import { codigo, leido, pedido } from '../unitarias/huespedes/huespedes-en-memoria';
import { casos, documento, filas, hotelConContacto, NUEVA, VIEJA } from './apoyo-huespedes';

/** Un documento, una sola ficha: al rotar la llave, al cruzarse y con la constancia de a quién se le escribió (#72). */
const c = casos();
let hotel: Awaited<ReturnType<typeof hotelConContacto>>;
beforeAll(async () => {
  hotel = await hotelConContacto();
});
const nuevo = async () => {
  const h = pedido({ documento: documento() });
  expect(codigo(await c.registrar.ejecutar(hotel.centro, h))).toBe('ok');
  return h;
};
const encontrados = async (texto: string, con = c) => {
  const r = await con.buscar.ejecutar(hotel.centro, texto);
  return r.ok ? r.valor.huespedes.map((h) => h.huespedId) : r.error.codigo;
};

describe('el documento del huésped sobre la base real', () => {
  it('tras rotar la llave se encuentra y se lee lo anterior, y no se duplica', async () => {
    const h = await nuevo();
    const rotada = casos([NUEVA, VIEJA]);
    const { numero } = h.documento!;
    expect(await encontrados(numero, rotada)).toEqual([h.huespedId]);
    expect(await rotada.revelar.ejecutar(hotel.centro, h.huespedId)).toMatchObject({
      valor: { numero },
    });
    expect(codigo(await rotada.registrar.ejecutar(hotel.centro, h))).toBe('ok');
    const otra = pedido({ documento: h.documento });
    expect(codigo(await rotada.registrar.ejecutar(hotel.centro, otra))).toBe(
      'huesped.documento_en_uso',
    );
  });

  it('mientras se rota la llave, dos instancias con distinta vigente no duplican la misma cédula', async () => {
    const [antes, despues] = [casos([VIEJA, NUEVA]), casos([NUEVA, VIEJA])];
    for (let i = 0; i < 20; i += 1) {
      const doc = documento();
      const altas = [antes, despues, antes, despues].map((x) =>
        x.registrar.ejecutar(hotel.centro, pedido({ documento: doc })),
      );
      expect((await Promise.all(altas)).map(codigo).filter((x) => x === 'ok')).toHaveLength(1);
    }
  });

  it('dos fichas que se cruzan el documento a la vez no se traban', async () => {
    const [ana, eva] = [await nuevo(), await nuevo()];
    const cruce = [ana, eva, ana, eva].map((x) =>
      c.editar.ejecutar(hotel.centro, x.huespedId, {
        version: 1,
        documento: (x === ana ? eva : ana).documento,
      }),
    );
    expect((await Promise.all(cruce)).map(codigo)).toEqual(
      Array(4).fill('huesped.documento_en_uso'),
    );
  });

  it('autorizar por WhatsApp guarda a qué número se envió, aunque luego cambie', async () => {
    const h = pedido({ documento: documento(), autorizacion: leido('whatsapp') });
    expect(codigo(await c.registrar.ejecutar(hotel.centro, h))).toBe('ok');
    const cambio = { version: 1, telefono: '3109999999' };
    expect(codigo(await c.editar.ejecutar(hotel.centro, h.huespedId, cambio))).toBe('ok');
    expect(
      await filas('SELECT telefono FROM autorizaciones_huesped WHERE huesped_id = $1', [
        h.huespedId,
      ]),
    ).toEqual([{ telefono: '+573001234567' }]);
  });
});
