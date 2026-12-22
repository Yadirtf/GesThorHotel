import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consultar } from './apoyo-habitaciones';
import { como, restaurarHoteles } from './apoyo-sedes';
import { TARIFAS } from './apoyo-tarifas';
import { fila, leidoDe, limpia, SEGUN_LEIDO, sembrarPorPersonas } from './apoyo-tarifas-personas';
import { usarIpsDesde } from './cliente';

/** Precio según las personas (#194): respuesta, lectura, base y auditoría no se contradicen. */
usarIpsDesde(56);
beforeAll(restaurarHoteles);
afterAll(restaurarHoteles);

describe('por personas: coherencia', () => {
  it('lo respondido, lo leído, lo guardado y lo auditado dicen lo mismo; repetir no audita', async () => {
    const llamar = await como('administrador');
    const mia = await sembrarPorPersonas(llamar);
    const auditados = () =>
      consultar<{ carga: { precios: Record<string, unknown>[] } }>(
        "SELECT carga FROM plataforma.outbox WHERE tipo = 'tarifas.base-cambiada' AND carga::text LIKE $1 ORDER BY ocurrido_en, id",
        [`%${mia.tipoId}%`],
      );
    const previos = (await auditados()).length;
    const una = { una: '80000', adicional: null };
    const cambio = { precios: [fila(mia.tipoId, '120000', una)] };
    const r = await llamar('PATCH', TARIFAS, cambio);
    limpia(r, 200, 'solo cambia el esquema');
    limpia(await llamar('PATCH', TARIFAS, cambio), 200, 'repetido');
    const esquema = { una: '80000.00', adicional: null };
    const { base } = await leidoDe(llamar, mia);
    expect(r.json?.base).toEqual([base]);
    expect(base).toEqual({ tipoId: mia.tipoId, precio: '120000.00', porPersonas: esquema });
    const eventos = await auditados();
    expect(eventos).toHaveLength(previos + 1);
    const cargas = eventos.flatMap((e) => e.carga.precios);
    expect(cargas).toContainEqual({
      tipoId: mia.tipoId,
      anterior: '120000.00',
      precio: '120000.00',
      porPersonasAnterior: SEGUN_LEIDO,
      porPersonas: esquema,
    });
    limpia(
      await llamar('PATCH', TARIFAS, { precios: [fila(mia.tipoId, '130000', null)] }),
      200,
      'volver a fijo',
    );
    const sql = `SELECT precio, precio_una, personas_incluidas, precio_adicional FROM tarifas_base
                  WHERE tipo_id = $1`;
    expect(await consultar(sql, [mia.tipoId])).toEqual([
      { precio: '130000.00', precio_una: null, personas_incluidas: null, precio_adicional: null },
    ]);
  });
});
