import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  buscar,
  CONSULTAS,
  CORTESIAS,
  cortesia,
  dar,
  fotoDerechos,
  FUGA_CORTESIAS,
  nitDe,
  sinFuga,
} from './apoyo-cortesias';
import type { Sesion } from './apoyo-dispositivos';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { enviar, operador, quitarOperadores } from './apoyo-oferta';
import { restaurarHoteles } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Entradas hostiles de la propia operadora (#74): respuesta limpia, nada escrito y ningún NIT en el registro. */
const { hotelA, hotelB } = inject('entorno');
let sesiones: Sesion[];
let nitA: string;
let nitB: string;
let antes: unknown;
let marca: number;
let turno = 0;
/** Entre tres operadoras: cada una da hasta 20 veces por hora, valga o no el cuerpo. Aquí caben 60. */
const token = (): string => sesiones[(turno += 1) % sesiones.length]!.token;

usarIpsDesde(133);
beforeAll(async () => {
  marca = registroDesde().length;
  await restaurarHoteles();
  await quitarOperadores();
  sesiones = [];
  for (const persona of [hotelA, hotelA.administrador, hotelB])
    sesiones.push(await operador(persona));
  [nitA, nitB] = [await nitDe(hotelA), await nitDe(hotelB)];
  antes = await fotoDerechos();
});
afterAll(quitarOperadores);

describe('buscar por NIT', () => {
  it('solo da el hotel pedido, y las sedes de ningún otro', async () => {
    const r = await buscar(token(), { nit: nitB });
    sinFuga(r, 200, 'hotel B');
    expect(r.json).toMatchObject({ nit: nitB, razonSocial: 'Hotel Ataque B SAS' });
    expect((r.json?.sedes as { sedeId: string }[]).map((s) => s.sedeId).sort()).toEqual(
      [hotelB.sedeId, hotelB.sedeSinRol].sort(),
    );
    expect(r.texto).not.toContain(hotelA.empresaId);
  });

  it('comodines, inyección, unicode, a medias, listas y tipos cambiados: 400', async () => {
    for (const nit of [
      '%',
      `${nitB.slice(0, 6)}%`,
      `${nitB}' OR '1'='1`,
      `${nitB}'--`,
      `${nitB}\u0000`,
      `${nitB}\u200b`,
      nitB.replace(/\d/g, (d) => String.fromCharCode(0xff10 + Number(d))),
      `${nitB},${nitA}`,
      `${nitB}-x`,
      `-${nitB}`,
      '',
      '0',
      '9'.repeat(31),
      Number(nitB),
      [nitB],
      { $ne: null },
      null,
      true,
    ]) {
      const r = await buscar(token(), { nit });
      sinFuga(r, 400, JSON.stringify(nit));
      if (typeof nit === 'string' && nit.length > 5) expect(r.texto).not.toContain(nit);
    }
  });

  it('campos colados, __proto__, JSON roto, otro tipo de contenido y cuerpos enormes', async () => {
    for (const extra of [{ empresaId: hotelA.empresaId }, { sedes: true }, { operador: true }])
      sinFuga(await buscar(token(), { nit: nitB, ...extra }), 400, JSON.stringify(extra));
    const crudo = (texto: string, tipo = 'application/json') =>
      pedir('POST', CONSULTAS, {
        crudo: texto,
        cabeceras: { Authorization: `Bearer ${token()}`, 'Content-Type': tipo },
        desde: ipNueva(),
      });
    for (const texto of [
      `{"nit":"${nitB}","__proto__":{"nit":"1"}}`,
      `{"nit":"${nitB}"`,
      `"${nitB}"`,
      '[]',
      'null',
      '',
    ])
      sinFuga(await crudo(texto), 400, texto);
    for (const tipo of ['application/x-www-form-urlencoded', 'text/plain'])
      expect([400, 415]).toContain((await crudo(`nit=${nitB}`, tipo)).estado);
    expect([400, 413]).toContain((await buscar(token(), { nit: '9'.repeat(3_000_000) })).estado);
  });

  const HOTELES = '/api/v1/consola/hoteles';
  it('no hay ruta con el NIT en la dirección ni otro método que cambie hoteles', async () => {
    for (const metodo of ['GET', 'HEAD', 'PUT', 'PATCH', 'DELETE'])
      for (const ruta of [`${CONSULTAS}?nit=${nitB}`, `${CONSULTAS}/${nitB}`, CORTESIAS, HOTELES]) {
        // La lista (#112) sí se lee, sin NIT: la cubre clientes-consola.
        if (ruta === HOTELES && ['GET', 'HEAD'].includes(metodo)) continue;
        expect((await enviar(token(), metodo, ruta)).estado, `${metodo} ${ruta}`).toBe(404);
      }
    expect((await enviar(token(), 'GET', `${HOTELES}?nit=${nitB}`)).estado).toBe(400);
  });
});

describe('dar un módulo', () => {
  it('hoy ninguno está a la venta: 409 y no se escribe nada', async () => {
    for (const cambios of [{}, { origen: 'prueba', modulos: ['lavanderia', 'servicios'] }]) {
      const r = await dar(token(), cortesia(hotelB.empresaId, cambios));
      sinFuga(r, 409, JSON.stringify(cambios));
      expect(r.json?.codigo).toBe('derecho.modulo_no_disponible');
    }
    expect(await fotoDerechos()).toEqual(antes);
  });

  it('la sede de otro hotel, inventada o desactivada: 404', async () => {
    await consultar(`UPDATE sedes SET estado = 'inactiva' WHERE id = $1`, [hotelB.sedeSinRol]);
    for (const [hotelId, sedeId] of [
      [hotelB.empresaId, hotelA.sedeId],
      [hotelA.empresaId, hotelB.sedeId],
      [hotelB.empresaId, randomUUID()],
      [hotelB.empresaId, hotelB.sedeSinRol],
    ] as const) {
      const r = await dar(token(), cortesia(hotelId, { sedeId }));
      sinFuga(r, 404, sedeId);
      expect(r.json?.codigo).toBe('consola.sede_no_encontrada');
    }
    await restaurarHoteles();
    const r = await dar(token(), cortesia(randomUUID()));
    expect(r.json).toMatchObject({ estado: 404, codigo: 'consola.hotel_inexistente' });
    expect(await fotoDerechos()).toEqual(antes);
  });

  it('campos colados, origen pagado, días absurdos, módulos raros y textos vacíos: 400', async () => {
    for (const cambios of [
      { empresaId: hotelA.empresaId },
      { nit: nitB },
      { hotelId: `{${hotelB.empresaId}}` },
      { hotelId: [hotelB.empresaId] },
      { pagoRef: 'gratis' },
      { venceEn: null },
      { origen: 'suscripcion' },
      { dias: 0 },
      { dias: -1 },
      { dias: 1.5 },
      { dias: 366 },
      { dias: '15' },
      { modulos: [] },
      { modulos: ['nucleo'] },
      { modulos: ['__proto__'] },
      { modulos: ["x'); DROP TABLE sedes; --"] },
      { modulos: ['servicios\u0000'] },
      { modulos: Array(2_000).fill('servicios') },
      { modulos: 'servicios' },
      { motivo: '' },
      { motivo: ' \t\n' },
      { motivo: 'x'.repeat(501) },
      { solicitudId: `{${randomUUID()}}` },
      { solicitudId: null },
      { sedeId: '*' },
      { sedeId: [hotelB.sedeId] },
    ]) {
      const r = await dar(token(), cortesia(hotelB.empresaId, cambios));
      sinFuga(r, 400, JSON.stringify(cambios).slice(0, 80));
      expect(r.texto.length).toBeLessThan(2_000);
    }
    expect(await fotoDerechos()).toEqual(antes);
  });
});

describe('el registro de la API', () => {
  it('aunque la base falle a mitad de camino, no queda el NIT ni el motivo', async () => {
    const funciones =
      'FUNCTION plataforma.empresa_para_operador(uuid, text), plataforma.hotel_para_operador(uuid, uuid)';
    const motivo = 'Motivo que no se registra';
    await consultar(`REVOKE EXECUTE ON ${funciones} FROM gesthor_app`, []);
    try {
      for (const r of [
        await buscar(token(), { nit: nitB }),
        await dar(token(), cortesia(hotelB.empresaId, { motivo })),
      ])
        sinFuga(r, 500, 'sin permiso en la base');
    } finally {
      await consultar(`GRANT EXECUTE ON ${funciones} TO gesthor_app`, []);
    }
    const registro = registroDesde(marca);
    for (const secreto of [nitA, nitB, motivo, 'Hotel Ataque B'])
      expect(registro).not.toContain(secreto);
    expect((await buscar(token(), { nit: nitB })).texto).not.toMatch(FUGA_CORTESIAS);
  });
});
