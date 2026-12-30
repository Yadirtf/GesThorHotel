import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { CortesiasDeHotel } from '../../src/modulos/consola/aplicacion/cortesias-de-hotel';
import { VerFicha } from '../../src/modulos/consola/aplicacion/ver-ficha';
import { BuscadorHotelesPg } from '../../src/modulos/empresas/infraestructura/buscador-hoteles-pg';
import { CambiarDerechos } from '../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { ConsultarCoberturas } from '../../src/modulos/suscripciones/aplicacion/consultar-coberturas';
import { DarCortesia } from '../../src/modulos/suscripciones/aplicacion/dar-cortesia';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { RetirarCortesia } from '../../src/modulos/suscripciones/aplicacion/retirar-cortesia';
import { HistorialDerechosPg } from '../../src/modulos/suscripciones/infraestructura/historial-derechos-pg';
import { RepositorioDerechosPg } from '../../src/modulos/suscripciones/infraestructura/repositorio-derechos-pg';
import { FUENTE } from '../unitarias/suscripciones/derechos-en-memoria';
import { s } from './apoyo-habitaciones';
import { apoyoSegundoFactor } from './apoyo-segundo-factor';

/** Retirar pruebas y regalos desde la consola y ver su historial (#112), con los roles de producción. */
const { duenaInscrita } = apoyoSegundoFactor(s);
const ejecutor: EjecutorEmpresa = {
  ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(s.app, ctx, trabajo),
};
const repositorio = new RepositorioDerechosPg(ejecutor);
const buscador = new BuscadorHotelesPg(s.ejecutores.app);
const coberturas = new ConsultarCoberturas(repositorio, { ahora: () => new Date() }, [
  'servicios',
  'lavanderia',
]);
const cambiar = new CambiarDerechos(repositorio, FUENTE);
const cortesias = new CortesiasDeHotel(
  buscador,
  coberturas,
  new DarCortesia(cambiar),
  new RetirarCortesia(cambiar),
);
const ficha = new VerFicha(
  buscador,
  coberturas,
  { ejecutar: () => Promise.resolve(new Map()) },
  new HistorialDerechosPg(ejecutor),
);
type Sesion = { cuentaId: string; empresaId: string; sesionId: string };
let operadora: Sesion;
let hotelera: Sesion;
let sedeId: string;

async function duena(): Promise<Sesion> {
  const { activado } = await duenaInscrita();
  const sesion = await s.autenticar.ejecutar(activado.acceso.token);
  if (!sesion) throw new Error('Sin sesión');
  return sesion;
}
beforeAll(async () => {
  operadora = await duena();
  hotelera = await duena();
  await s.admin.pool.query('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [
    operadora.cuentaId,
  ]);
});
beforeEach(async () => {
  await s.admin.pool.query('DELETE FROM movimientos_derecho WHERE empresa_id = $1', [
    hotelera.empresaId,
  ]);
  sedeId = randomUUID();
  await s.admin.pool.query(
    `INSERT INTO sedes (empresa_id, id, nombre, ciudad) VALUES ($1, $2, gen_random_uuid(), 'Cali')`,
    [hotelera.empresaId, sedeId],
  );
});
afterAll(async () => {
  await s.admin.pool.query('DELETE FROM plataforma.operadores');
});

const donde = () => ({ hotelId: hotelera.empresaId, sedeId });
const dar = (modulos: string[]) =>
  cortesias.otorgar(operadora, donde(), {
    modulos,
    origen: 'regalo',
    motivo: 'Feria hotelera',
    dias: 15,
    solicitudId: randomUUID(),
  });
/** Lo retira con el vencimiento que tiene ahora. */
async function retirar(modulos: string[], quien = operadora): Promise<string> {
  const { rows } = await s.admin.pool.query<{ vence_en: Date }>(
    'SELECT max(vence_en) AS vence_en FROM movimientos_derecho WHERE sede_id = $1',
    [sedeId],
  );
  const venceEn = rows[0]!.vence_en;
  const r = await cortesias.retirar(quien, donde(), {
    modulos: modulos.map((modulo) => ({ modulo, venceEn })),
    motivo: ' Terminó la feria ',
  });
  return r.ok
    ? r.valor.coberturas.map((c) => `${c.modulo} ${c.estado}`).join(', ')
    : r.error.codigo;
}

it('la ficha se lee por el id del hotel; uno inventado no existe y a quien no opera no se le dice', async () => {
  const hotelId = hotelera.empresaId;
  expect(await buscador.porId(operadora, hotelId)).toMatchObject({ hotelId });
  expect(await buscador.porId(operadora, randomUUID())).toBeNull();
  for (const id of [hotelId, randomUUID()])
    expect(await buscador.porId(hotelera, id)).toBe('sin-permiso');
});

describe('retirar un regalo', () => {
  it('queda en solo lectura, con motivo, a nombre del operador y con su evento; repetirlo no cambia nada', async () => {
    await dar(['servicios']);
    expect(await retirar(['servicios'])).toBe('servicios solo-lectura');
    expect(await retirar(['servicios'])).toBe('servicios solo-lectura');
    const { rows } = await s.admin.pool.query(
      `SELECT motivo, actor_id, origen FROM movimientos_derecho WHERE sede_id = $1 AND tipo = 'revocar'`,
      [sedeId],
    );
    expect(rows).toEqual([
      { motivo: 'Terminó la feria', actor_id: operadora.cuentaId, origen: 'regalo' },
    ]);
    const { rows: eventos } = await s.admin.pool.query(
      `SELECT usuario_id FROM plataforma.outbox WHERE sede_id = $1 AND tipo = 'suscripciones.modulo-apagado'`,
      [sedeId],
    );
    expect(eventos).toEqual([{ usuario_id: operadora.cuentaId }]);
  });

  it('la ficha cuenta lo último primero, con su motivo', async () => {
    await dar(['servicios']);
    await retirar(['servicios']);
    const r = await ficha.ejecutar(operadora, hotelera.empresaId);
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor.historial).toMatchObject([
      { sedeId, modulo: 'servicios', tipo: 'revocar', venceEn: null, motivo: 'Terminó la feria' },
      { sedeId, modulo: 'servicios', tipo: 'otorgar', origen: 'regalo', motivo: 'Feria hotelera' },
    ]);
    expect(r.valor.historial[0]?.registradoEn).toBeInstanceOf(Date);
  });

  it('sin ser operador no se retira, ni por la consola ni escribiendo en la base', async () => {
    await dar(['servicios']);
    expect(await retirar(['servicios'], hotelera)).toBe('consola.solo_operador');
    const contexto = {
      empresaId: hotelera.empresaId,
      sedeActivaId: sedeId,
      sedesPermitidas: [sedeId],
      usuarioId: hotelera.cuentaId,
      soloLectura: false,
    };
    const { rows } = await s.admin.pool.query<{ vence_en: Date }>(
      'SELECT vence_en FROM movimientos_derecho WHERE sede_id = $1',
      [sedeId],
    );
    const r = await cambiar.retirarCortesia(contexto as never, {
      modulos: [{ modulo: 'servicios', venceEn: rows[0]!.vence_en }],
      motivo: 'Me lo quito',
    });
    expect(r).toMatchObject({ ok: false, error: { codigo: 'derecho.solo_operador' } });
  });

  it('retirar lo que otro módulo necesita mientras se da ese otro: nunca queda uno sin lo suyo', async () => {
    for (let vuelta = 0; vuelta < 10; vuelta += 1) {
      await s.admin.pool.query('DELETE FROM movimientos_derecho WHERE sede_id = $1', [sedeId]);
      await dar(['servicios']);
      const [alta, baja] = await Promise.all([dar(['lavanderia']), retirar(['servicios'])]);
      const ganoLaBaja = !baja.startsWith('derecho.');
      expect([alta.ok, ganoLaBaja].filter(Boolean), baja).toHaveLength(1);
    }
  });
});
