import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { contextoDeOperador } from '../../src/compartido/aplicacion/acceso/contexto-de-operador';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { CortesiasDeHotel } from '../../src/modulos/consola/aplicacion/cortesias-de-hotel';
import { BuscadorHotelesPg } from '../../src/modulos/empresas/infraestructura/buscador-hoteles-pg';
import { CambiarDerechos } from '../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { ConsultarCoberturas } from '../../src/modulos/suscripciones/aplicacion/consultar-coberturas';
import { DarCortesia } from '../../src/modulos/suscripciones/aplicacion/dar-cortesia';
import { RetirarCortesia } from '../../src/modulos/suscripciones/aplicacion/retirar-cortesia';
import { RepositorioDerechosPg } from '../../src/modulos/suscripciones/infraestructura/repositorio-derechos-pg';
import { FUENTE } from '../unitarias/suscripciones/derechos-en-memoria';
import { apoyoSegundoFactor } from './apoyo-segundo-factor';
import { armarSesionesPg } from './apoyo-sesiones';
import { conectarComoApp } from './rls/conexion-como-app';

/** Pruebas y regalos de módulos desde la consola (#74) sobre PostgreSQL, con los roles de producción. */
const s = armarSesionesPg();
const { duenaInscrita } = apoyoSegundoFactor(s);
const app = conectarComoApp();
const repositorio = new RepositorioDerechosPg({
  ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
});
const reloj = { atraso: 0, ahora: () => new Date(Date.now() - reloj.atraso) };
const cambiar = new CambiarDerechos(repositorio, FUENTE);
const darCortesia = new DarCortesia(cambiar);
const cortesias = new CortesiasDeHotel(
  new BuscadorHotelesPg(s.ejecutores.app),
  new ConsultarCoberturas(repositorio, reloj, ['servicios', 'lavanderia']),
  darCortesia,
  new RetirarCortesia(cambiar),
);
type Sesion = { cuentaId: string; empresaId: string; sesionId: string };

async function duena(): Promise<Sesion> {
  const { activado } = await duenaInscrita();
  const sesion = await s.autenticar.ejecutar(activado.acceso.token);
  if (!sesion) throw new Error('Sin sesión');
  return sesion;
}
let operadora: Sesion;
let hotelera: Sesion;
let nit: string;
let sedes: string[];

beforeAll(async () => {
  [operadora, hotelera] = await Promise.all([duena(), duena()]);
  await s.admin.pool.query('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [
    operadora.cuentaId,
  ]);
  const { rows } = await s.admin.pool.query<{ nit: string }>(
    'SELECT nit FROM empresas WHERE empresa_id = $1',
    [hotelera.empresaId],
  );
  nit = rows[0]?.nit ?? '';
});
beforeEach(async () => {
  await s.admin.pool.query('DELETE FROM movimientos_derecho WHERE empresa_id = $1', [
    hotelera.empresaId,
  ]);
  sedes = [randomUUID(), randomUUID()];
  await s.admin.pool.query(
    `INSERT INTO sedes (empresa_id, id, nombre, ciudad) VALUES ($1, $2, gen_random_uuid(), 'Cali'), ($1, $3, gen_random_uuid(), 'Cali')`,
    [hotelera.empresaId, ...sedes],
  );
});
afterAll(async () => {
  await s.admin.pool.query('DELETE FROM plataforma.operadores');
  await app.pool.end();
  await s.cerrarConexiones();
});

const cortesia = (cambios: object = {}) => ({
  modulos: ['servicios'],
  origen: 'prueba' as const,
  motivo: 'Quiere probarlo',
  dias: 15,
  solicitudId: randomUUID(),
  ...cambios,
});
const dar = async (sede = 0, pedido = cortesia(), quien = operadora) => {
  const r = await cortesias.otorgar(
    quien,
    { hotelId: hotelera.empresaId, sedeId: sedes[sede] ?? '' },
    pedido,
  );
  return r.ok
    ? r.valor.coberturas.map((c) => [sedes.indexOf(c.sedeId), c.modulo, c.origen])
    : r.error.codigo;
};
const filas = async () =>
  (
    await s.admin.pool.query<object>(
      'SELECT actor_id, sede_id FROM movimientos_derecho WHERE empresa_id = $1',
      [hotelera.empresaId],
    )
  ).rows;

describe('buscar un hotel por su NIT', () => {
  it('muestra razón social y sedes activas, a un operador', async () => {
    await s.admin.pool.query(`UPDATE sedes SET estado = 'inactiva' WHERE id = $1`, [sedes[1]]);
    const r = await cortesias.consultar(operadora, nit);
    expect(r.ok && r.valor.nit).toBe(nit);
    const ids = r.ok ? r.valor.sedes.map((x) => x.sedeId) : [];
    expect([ids.includes(sedes[0] ?? ''), ids.includes(sedes[1] ?? '')]).toEqual([true, false]);
    expect(await dar(1)).toBe('consola.sede_no_encontrada');
  });

  it('sin ser operador responde lo mismo exista o no el NIT', async () => {
    for (const n of [nit, '899999068']) {
      expect(await cortesias.consultar(hotelera, n)).toMatchObject({
        error: { codigo: 'consola.solo_operador' },
      });
    }
    expect(await dar(0, cortesia(), hotelera)).toBe('consola.solo_operador');
    expect(await filas()).toEqual([]);
  });

  it('un NIT mal escrito o sin registrar lo dice', async () => {
    expect(await cortesias.consultar(operadora, '12')).toMatchObject({
      error: { codigo: 'consola.nit_invalido' },
    });
    expect(await cortesias.consultar(operadora, '899999068')).toMatchObject({
      error: { codigo: 'consola.hotel_no_encontrado' },
    });
  });
});

describe('dar pruebas y regalos', () => {
  it('queda en la sede, a nombre del operador, y con su evento en el hotel', async () => {
    expect(await dar()).toEqual([[0, 'servicios', 'prueba']]);
    expect(await filas()).toEqual([{ actor_id: operadora.cuentaId, sede_id: sedes[0] }]);
    const { rows } = await s.admin.pool.query(
      `SELECT empresa_id, usuario_id FROM plataforma.outbox
        WHERE sede_id = $1 AND tipo = 'suscripciones.modulo-encendido'`,
      [sedes[0]],
    );
    expect(rows).toEqual([{ empresa_id: hotelera.empresaId, usuario_id: operadora.cuentaId }]);
  });

  it('con el reloj de la API atrasado, la respuesta ya trae lo que se acaba de dar', async () => {
    reloj.atraso = 5_000;
    expect(await dar()).toEqual([[0, 'servicios', 'prueba']]);
    reloj.atraso = 0;
  });

  it('si deja de ser operador entre buscar y escribir, la base lo rechaza y se traduce', async () => {
    const contexto = contextoDeOperador(
      hotelera,
      hotelera.empresaId,
      { activa: sedes[0] ?? '', permitidas: [sedes[0] ?? ''] },
      false,
    );
    expect(await darCortesia.ejecutar(contexto, cortesia())).toMatchObject({
      error: { codigo: 'derecho.solo_operador' },
    });
    expect(await filas()).toEqual([]);
  });

  it('una sede de otro hotel no se alcanza con este NIT', async () => {
    const { rows } = await s.admin.pool.query<{ id: string }>(
      'SELECT id FROM sedes WHERE empresa_id = $1',
      [operadora.empresaId],
    );
    const r = await cortesias.otorgar(
      operadora,
      { hotelId: hotelera.empresaId, sedeId: rows[0]?.id ?? '' },
      cortesia(),
    );
    expect(r).toMatchObject({ error: { codigo: 'consola.sede_no_encontrada' } });
  });

  it('la prueba es una por hotel: en otra sede la rechaza la base; un regalo sí se puede', async () => {
    await dar(0);
    expect(await dar(1)).toBe('derecho.prueba_ya_usada');
    expect(await dar(1, cortesia({ origen: 'regalo' }))).toContainEqual([1, 'servicios', 'regalo']);
  });

  it('la misma solicitud en otra sede es un conflicto', async () => {
    const pedido = cortesia({ origen: 'regalo' });
    await dar(0, pedido);
    expect(await dar(1, pedido)).toBe('derecho.solicitud_en_conflicto');
    expect(await dar(1, { ...pedido, modulos: ['motor-reservas'] })).toBe(
      'derecho.solicitud_en_conflicto',
    );
  });

  it('a la vez: la misma solicitud da una vez, y dos pruebas en dos sedes dejan una', async () => {
    const pedido = cortesia();
    const iguales = await Promise.all([1, 2, 3, 4].map(() => dar(0, pedido)));
    expect(iguales.every((r) => Array.isArray(r))).toBe(true);
    expect(await filas()).toHaveLength(1);
    const lavanderia = () => cortesia({ modulos: ['servicios', 'lavanderia'], origen: 'prueba' });
    await s.admin.pool.query('DELETE FROM movimientos_derecho WHERE empresa_id = $1', [
      hotelera.empresaId,
    ]);
    const r = await Promise.all([dar(0, lavanderia()), dar(1, lavanderia())]);
    expect(r.filter((x) => x === 'derecho.prueba_ya_usada')).toHaveLength(1);
    expect(await filas()).toHaveLength(2);
  });

  it('la base no deja que un hotel se dé módulos, aunque el código falle', async () => {
    await expect(
      s.admin.pool.query(
        `INSERT INTO movimientos_derecho
           (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, motivo, solicitud_id, actor_id)
         VALUES ($1, $2, 'servicios', 'otorgar', 'regalo', now(), now() + interval '1 day', 'x',
                 gen_random_uuid(), $3)`,
        [hotelera.empresaId, sedes[0], hotelera.cuentaId],
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
