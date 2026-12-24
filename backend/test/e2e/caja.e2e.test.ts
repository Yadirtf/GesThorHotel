import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { AbrirCaja } from '../../src/modulos/folios/aplicacion/abrir-caja';
import { CerrarCaja } from '../../src/modulos/folios/aplicacion/cerrar-caja';
import { ConsultarCaja } from '../../src/modulos/folios/aplicacion/consultar-caja';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { CUENTA as YO } from '../unitarias/identidad/sesiones-en-memoria';
import { cajaEnMemoria, montos } from '../unitarias/folios/caja-en-memoria';
import { pesos } from '../unitarias/folios/folios-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO, ROSA } from './apoyo-autorizacion';

/** Abrir, contar y cerrar la caja por HTTP (#97). */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const AJENA = uuid(77);
const personas = [{ miembroId: ROSA, cuentaId: AJENA, nombre: 'Rosa' }];
const c = cajaEnMemoria(personas);
const sembrar = (id: string, abiertoPor: string) =>
  c.turnos.set(id, { id, abiertoPor, abiertoEn: new Date(), base: pesos(5_000n), cierre: null });
const conRol = (rol: RolSede) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const RUTA = '/api/v1/caja';
const ver = (ruta = '') => a.con(a.api.get(`${RUTA}${ruta}`), SEDE_1);
const abrir = (cuerpo: object = {}) =>
  a
    .con(a.api.post(`${RUTA}/turnos`), SEDE_1)
    .send({ turnoId: uuid(1), base: '5000.00', ...cuerpo });
const CEROS = { efectivo: '0.00', tarjeta: '0.00', nequi: '0.00', transferencia: '0.00' };
const cerrar = (contado: object = {}, diferencias: unknown = [], id = uuid(1)) =>
  a
    .con(a.api.post(`${RUTA}/turnos/${id}/cierre`), SEDE_1)
    .send({ contado: { ...CEROS, efectivo: '5000.00', ...contado }, diferencias });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: AbrirCaja, useValue: c.abrir },
    { provide: CerrarCaja, useValue: c.cerrar },
    { provide: ConsultarCaja, useValue: c.consultar },
  ]);
  app = a.app;
});
beforeEach(() => {
  c.turnos.clear();
  c.recibido.clear();
  conRol('recepcion');
});
afterAll(() => app.close());

describe('abrir', () => {
  it('queda abierta con su base; repetir el pedido no abre otra', async () => {
    const r = await abrir().expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({ abierta: { id: uuid(1), base: '5000.00' }, otrasAbiertas: [] });
    await abrir().expect(200);
    expect((await abrir({ base: '1.00' }).expect(409)).body).toMatchObject({
      codigo: 'caja.ya_abierta',
    });
    expect((await abrir({ turnoId: uuid(2) }).expect(409)).body).toMatchObject({
      codigo: 'caja.ya_abierta',
    });
    expect(c.turnos.size).toBe(1);
  });

  it('una base que no va: 400', async () => {
    await abrir({ base: '-1.00' }).expect(400);
    expect(c.turnos.size).toBe(0);
  });
});

describe('cerrar', () => {
  it('si no cuadra dice cuánto y sigue abierta; con el motivo, cierra', async () => {
    sembrar(uuid(1), YO);
    c.recibido.set(uuid(1), montos({ nequi: 2_000n }));
    const r = await cerrar().expect(200);
    const diferencias = [{ medio: 'nequi', valor: '-2000.00' }];
    expect(r.body).toEqual({ turno: null, diferencias });
    const explicadas = [{ ...diferencias[0], motivo: 'por-confirmar' }];
    const cerrada = await cerrar({}, explicadas).expect(200);
    expect(cerrada.body).toMatchObject({
      diferencias: [],
      turno: {
        propia: true,
        cierre: {
          cerradaPor: null,
          arqueo: [
            { medio: 'efectivo', esperado: '5000.00', diferencia: '0.00', motivo: null },
            { medio: 'tarjeta' },
            { medio: 'nequi', diferencia: '-2000.00', motivo: 'por-confirmar' },
            { medio: 'transferencia', anuladoDespues: '0.00' },
          ],
        },
      },
    });
  });

  it('abierta, ninguna respuesta dice cuánto debería haber', async () => {
    sembrar(uuid(1), YO);
    c.recibido.set(uuid(1), montos({ efectivo: 123_456n }));
    const textos = await Promise.all([
      ver(),
      ver('/turnos?estado=abiertas'),
      ver(`/turnos/${uuid(1)}`),
    ]);
    for (const { text } of textos) expect(text).not.toMatch(/123456|128456|esperado/);
  });

  it('un conteo o un motivo que no van: 400, y sigue abierta', async () => {
    sembrar(uuid(1), YO);
    await cerrar({ efectivo: '-1.00' }).expect(400);
    const motivo = [{ medio: 'efectivo', valor: '-1.00', motivo: 'por-confirmar' }];
    expect((await cerrar({}, motivo).expect(400)).body).toMatchObject({
      codigo: 'caja.motivo_invalido',
    });
    expect(c.turnos.get(uuid(1))?.cierre).toBeNull();
  });
});

describe('la de otra persona', () => {
  beforeEach(() => {
    sembrar(uuid(5), AJENA);
  });

  it('recepción solo sabe que está abierta', async () => {
    expect((await ver().expect(200)).body).toMatchObject({
      ...{ abierta: null, otrasAbiertas: [{ nombre: 'Rosa' }] },
    });
    expect((await ver('/turnos?estado=abiertas').expect(200)).body).toEqual({
      ...{ turnos: [], siguiente: null },
    });
    const mensajes = await Promise.all(
      [uuid(5), uuid(6)].map(
        async (id) =>
          ((await ver(`/turnos/${id}`).expect(404)).body as { mensaje: string }).mensaje,
      ),
    );
    expect(new Set(mensajes).size).toBe(1);
    await cerrar({}, [], uuid(5)).expect(404);
    await cerrar({}, [], 'no-es-un-id').expect(404);
  });

  it('el administrador la ve y la cierra', async () => {
    conRol('administrador');
    expect((await ver('/turnos?estado=abiertas').expect(200)).body).toMatchObject({
      turnos: [{ persona: { miembroId: ROSA, nombre: 'Rosa' }, propia: false, cierre: null }],
    });
    await cerrar({}, [], uuid(5)).expect(200);
    expect(c.eventos.at(-1)).toMatchObject({
      ...{ tipo: 'folios.caja-cerrada', carga: { miembroId: ROSA, diferencias: [] } },
    });
  });
});

it.each(['?estado=todas', '', '?estado=cerradas&cursor=x', '?estado=cerradas&de=otro'])(
  'listar con %j: 400',
  async (consulta) => {
    await ver(`/turnos${consulta}`).expect(400);
  },
);

it('sin llevar cuentas, 403; con PIN pide la contraseña en todas', async () => {
  conRol('camarera');
  await ver().expect(403);
  await abrir().expect(403);
  conRol('recepcion');
  const autenticar = app.get(AutenticarAcceso);
  const original = autenticar.ejecutar.bind(autenticar);
  const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
    const sesion = await original(token);
    return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
  });
  for (const pedido of [ver(), abrir(), cerrar(), ver('/turnos?estado=cerradas')])
    expect((await pedido.expect(403)).body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
  conPin.mockRestore();
});
