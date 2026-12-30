import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import {
  buscar,
  consolaAbierta,
  cortesia,
  dar,
  fotoDerechos,
  limpiarDerechos,
  nitDe,
} from './apoyo-cortesias';
import type { Sesion } from './apoyo-dispositivos';
import { consultar, estados } from './apoyo-habitaciones';
import { operador, quitarOperadores } from './apoyo-oferta';
import { usarIpsDesde } from './cliente';

/**
 * Carreras y límites (#74). Por HTTP toda cortesía da hoy 409, así que las que escriben usan el mismo código y los
 * mismos roles con los módulos a la venta: lo que aquí es «falla» sería un 500 el día que uno pase a `disponible`.
 */
const { hotelA, hotelB } = inject('entorno');
const abiertas = Array.from({ length: 6 }, consolaAbierta);
let ana: Sesion & { cuentaId: string };
let beto: Sesion & { cuentaId: string };

usarIpsDesde(188);
beforeAll(async () => {
  await quitarOperadores();
  ana = await operador(hotelA.administrador);
  beto = await operador(hotelB.administrador);
});
beforeEach(limpiarDerechos);
afterAll(async () => {
  await limpiarDerechos();
  await quitarOperadores();
  await Promise.all(abiertas.map((c) => c.cerrar()));
});

const abierta = (pedido: ReturnType<typeof cortesia>, i = 0): Promise<string> =>
  i % 2
    ? abiertas[i]!.dar(beto, hotelB.empresaId, pedido)
    : abiertas[i]!.dar(ana, hotelA.empresaId, pedido);
const filas = () =>
  consultar('SELECT id FROM movimientos_derecho WHERE empresa_id = $1', [hotelB.empresaId]);
const enOrden = (rs: readonly string[]) => [...rs].sort();

describe('a la vez', () => {
  it('la misma solicitud, desde dos operadoras: se da una vez', async () => {
    const pedido = cortesia(hotelB.empresaId);
    const rs = await Promise.all(abiertas.map((_, i) => abierta(pedido, i)));
    expect(rs).toEqual(Array(6).fill('dado'));
    expect(await filas()).toHaveLength(1);
  });

  it('muchos regalos distintos no pasan el tope: lo encimado se da una vez', async () => {
    const rs = await Promise.all(
      abiertas.map((_, i) => abierta(cortesia(hotelB.empresaId, { dias: 30 }), i)),
    );
    expect(enOrden(rs)).toEqual(['dado', ...Array<string>(5).fill('derecho.ya_cubierto')]);
    expect(await filas()).toHaveLength(1);
  });

  it('una prueba en cada sede: queda una sola', async () => {
    const rs = await Promise.all(
      abiertas.map((_, i) =>
        abierta(
          cortesia(hotelB.empresaId, {
            origen: 'prueba',
            sedeId: i % 2 ? hotelB.sedeId : hotelB.sedeSinRol,
          }),
          i,
        ),
      ),
    );
    expect(rs.filter((r) => r === 'dado')).toHaveLength(1);
    expect(rs.filter((r) => r.startsWith('falla'))).toEqual([]);
    expect(await filas()).toHaveLength(1);
  });

  it('dos pruebas con los mismos módulos en otro orden, en dos sedes: gana una y ninguna se bloquea', async () => {
    const admin = conectarBasePrueba();
    try {
      for (let vuelta = 0; vuelta < 6; vuelta += 1) {
        await limpiarDerechos();
        const otra = await admin.pool.connect();
        // Una tercera prueba, sin confirmar, los junta en el mismo punto; después se deshace.
        await otra.query('BEGIN');
        await otra.query(
          `INSERT INTO movimientos_derecho
             (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, motivo, solicitud_id, actor_id)
           VALUES ($1, $2, 'lavanderia', 'otorgar', 'prueba', now(), now() + interval '1 day', 'x',
                   gen_random_uuid(), $3)`,
          [hotelB.empresaId, hotelB.sedeId, ana.cuentaId],
        );
        const pedir = (sedeId: string, modulos: string[], i: number) =>
          abierta(cortesia(hotelB.empresaId, { sedeId, modulos, origen: 'prueba' }), i);
        const alReves = pedir(hotelB.sedeId, ['lavanderia', 'servicios'], 0);
        await esperar(80);
        const derecho = pedir(hotelB.sedeSinRol, ['servicios', 'lavanderia'], 1);
        await esperar(80);
        await otra.query('ROLLBACK');
        otra.release();
        const rs = enOrden(await Promise.all([alReves, derecho]));
        expect(rs, `vuelta ${vuelta}`).toEqual(['dado', 'derecho.prueba_ya_usada']);
        expect(await filas()).toHaveLength(2);
      }
    } finally {
      await admin.pool.end();
    }
  });
});

describe('repetir y escribir raro', () => {
  it('la misma solicitud con otros datos es un conflicto', async () => {
    const pedido = cortesia(hotelB.empresaId);
    expect(await abierta(pedido)).toBe('dado');
    const foto = await fotoDerechos();
    for (const cambios of [
      { origen: 'prueba' },
      { dias: 10 },
      { modulos: ['lavanderia'] },
      { sedeId: hotelB.sedeSinRol },
    ]) {
      const r = await abierta({ ...pedido, ...cambios });
      expect(r, JSON.stringify(cambios)).toBe('derecho.solicitud_en_conflicto');
    }
    expect(await fotoDerechos()).toEqual(foto);
  });

  it.each([
    ['con un módulo más', { modulos: ['servicios', 'lavanderia'], sede: '' }],
    ['con otro módulo en otra sede', { modulos: ['motor-reservas'], sede: 'otra' }],
  ])('repetida %s tampoco pasa por la misma', async (_n, { modulos, sede }) => {
    const pedido = cortesia(hotelB.empresaId);
    expect(await abierta(pedido)).toBe('dado');
    const sedeId = sede ? hotelB.sedeSinRol : pedido.sedeId;
    const r = await abierta({ ...pedido, modulos, sedeId });
    expect([r, (await filas()).length]).toEqual(['derecho.solicitud_en_conflicto', 1]);
  });

  it.each([
    ['NUL', 'Quiere\u0000probarlo'],
    ['sustituto suelto', 'Quiere \ud800'],
    ['500 emojis partidos', '🏨'.repeat(250)],
    ['espacios de ancho raro', '\u3000\ufeffhola\u00a0'],
    ['inyección', "x'); DELETE FROM sedes; --"],
  ])('un motivo con %s se guarda o se rechaza, pero no rompe', async (_n, motivo) => {
    expect(await abierta(cortesia(hotelB.empresaId, { motivo }))).toMatch(/^dado$|^derecho\./);
  });

  it('el hecho que llega al registro del hotel no lleva el motivo ni la solicitud', async () => {
    const motivo = `Secreto ${randomUUID()}`;
    expect(await abierta(cortesia(hotelB.empresaId, { motivo }))).toBe('dado');
    const [hecho] = await consultar<{ carga: object }>(
      `SELECT carga FROM plataforma.outbox WHERE empresa_id = $1 AND tipo = 'suscripciones.modulo-encendido'
        ORDER BY ocurrido_en DESC LIMIT 1`,
      [hotelB.empresaId],
    );
    expect(Object.keys(hecho!.carga).sort()).toEqual(['desde', 'modulo', 'origen', 'venceEn']);
    expect(JSON.stringify(hecho)).not.toContain(motivo);
  });
});

describe('límites por cuenta, desde muchas redes', () => {
  it('no más de 30 búsquedas por minuto ni 20 entregas por hora, y uno no gasta el otro', async () => {
    const nit = await nitDe(hotelB);
    const buscadas = estados(
      await Promise.all(Array.from({ length: 40 }, () => buscar(beto.token, { nit }))),
    );
    expect(buscadas).toEqual({ 200: 30, 429: 10 });
    const antes = await fotoDerechos();
    const dadas = estados(
      await Promise.all(
        Array.from({ length: 30 }, () => dar(beto.token, cortesia(hotelB.empresaId))),
      ),
    );
    expect(dadas).toEqual({ 409: 20, 429: 10 });
    expect(await fotoDerechos()).toEqual(antes);
  });
});
