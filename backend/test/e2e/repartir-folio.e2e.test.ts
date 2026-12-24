import type { INestApplication } from '@nestjs/common';
import { fechaEn } from '@gesthor/dominio';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { CargarConsumo } from '../../src/modulos/folios/aplicacion/cargar-consumo';
import { AnularMovimiento } from '../../src/modulos/folios/aplicacion/anular-movimiento';
import { RegistrarPago } from '../../src/modulos/folios/aplicacion/registrar-pago';
import { RepartirCuenta } from '../../src/modulos/folios/aplicacion/repartir-cuenta';
import { SIN_DIVIDIR } from '../../src/modulos/folios/dominio/reparto';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { cuentaDe, foliosEnMemoria, RESERVA } from '../unitarias/folios/folios-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Dividir la cuenta por HTTP (#96), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const f = foliosEnMemoria(cuentaDe(hoy), new Date().toISOString());
const conRol = (rol: RolSede) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const enviar = (que: string, cuerpo: object, reserva: string = RESERVA) =>
  a.con(a.api.post(`/api/v1/reservas/${reserva}/folio/${que}`), SEDE_1).send(cuerpo);
const hospedaje = (...porcentajes: unknown[]) => ({
  versionVista: 0,
  cargos: [{ consumoId: null as unknown, porcentajes }],
});

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: CargarConsumo, useValue: f.cargar },
    { provide: RegistrarPago, useValue: f.pagar },
    { provide: RepartirCuenta, useValue: f.repartir },
    { provide: AnularMovimiento, useValue: f.anular },
  ]);
  app = a.app;
});
beforeEach(() => {
  f.movimientos.length = 0;
  f.estado.repartos = SIN_DIVIDIR;
  conRol('recepcion');
});
afterAll(() => app.close());

describe('dividir por HTTP', () => {
  it('sin dividir es una sola cuenta; dividida dice lo de cada una', async () => {
    const antes = await enviar('consumos', {
      ...{ movimientoId: uuid(1), concepto: 'Agua', monto: '5000.00' },
    }).expect(200);
    expect(antes.body).toMatchObject({
      cuentas: [{ numero: 1, saldo: '545000.00' }],
      ...{ repartoHospedaje: [100], versionReparto: 0 },
      movimientos: [{ cuenta: null, porcentajes: [100] }],
    });
    const r = await enviar('repartos', hospedaje(30, 70)).expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({
      cuentas: [
        { numero: 1, saldo: '167000.00' },
        { numero: 2, saldo: '378000.00' },
      ],
      ...{ repartoHospedaje: [30, 70], versionReparto: 1, saldo: '545000.00' },
    });
    const pago = { movimientoId: uuid(2), medio: 'nequi', monto: '378000.00' };
    const pagada = await enviar('pagos', { ...pago, cuenta: 2, saldoVisto: '378000.00' });
    expect(pagada.body).toMatchObject({
      movimientos: [{}, { cuenta: 2, porcentajes: null }],
      cuentas: [{ saldo: '167000.00' }, { saldo: '0.00' }],
    });
    const junta = await enviar('repartos', { ...hospedaje(100), versionVista: 1 }).expect(409);
    expect(junta.body).toMatchObject({ codigo: 'folio.reparto_deja_a_favor' });
  });

  it.each([
    [0, 100],
    [34, 33, 33],
  ])(
    'anulado el único cargo repartido %j, sus porcentajes siguen sumando 100',
    async (...partes) => {
      const agua = { movimientoId: uuid(1), concepto: 'Agua', monto: '5000.00' };
      await enviar('consumos', agua).expect(200);
      const cargos = [{ consumoId: uuid(1), porcentajes: partes }];
      await enviar('repartos', { versionVista: 0, cargos }).expect(200);
      const r = await enviar(`consumos/${uuid(1)}/anulacion`, { motivo: 'repetido' }).expect(200);
      expect(r.body).toMatchObject({
        cuentas: [{ numero: 1, saldo: '540000.00' }],
        movimientos: [{ porcentajes: partes }, { porcentajes: partes }],
      });
    },
  );

  it.each([
    ['suma 99', hospedaje(50, 49)],
    ['negativo', hospedaje(150, -50)],
    ['decimal', hospedaje(33.3, 66.7)],
    ['texto', hospedaje('50', '50')],
    ['seis cuentas', hospedaje(50, 10, 10, 10, 10, 10)],
    ['vacío', hospedaje()],
    ['sin cargos', { versionVista: 0, cargos: [] }],
    ['sin versión', { cargos: hospedaje(100).cargos }],
    [
      'un cargo que no es un id',
      { versionVista: 0, cargos: [{ consumoId: 'x', porcentajes: [100] }] },
    ],
    ['datos de más', { ...hospedaje(100), nombre: 'Ana' }],
  ])('%s: 400', async (_, cuerpo) => {
    await enviar('repartos', cuerpo).expect(400);
    expect(f.estado.repartos.version).toBe(0);
  });

  it.each([0, 6, 1.5, '2', null])('un pago a la cuenta %j: 400', async (cuenta) => {
    const pago = { movimientoId: uuid(2), medio: 'nequi', monto: '1.00', saldoVisto: '540000.00' };
    await enviar('pagos', { ...pago, cuenta }).expect(400);
  });

  it('una reserva o un cargo que no están son 404', async () => {
    await enviar('repartos', hospedaje(0, 100), uuid(9)).expect(404);
    await enviar('repartos', hospedaje(0, 100), 'x').expect(404);
    const cargos = [{ consumoId: uuid(9), porcentajes: [0, 100] }];
    await enviar('repartos', { versionVista: 0, cargos }).expect(404);
  });

  it.each(['ama-de-llaves', 'mantenimiento', 'contador'] as const)('%s no divide', async (rol) => {
    conRol(rol);
    await enviar('repartos', hospedaje(0, 100)).expect(403);
  });
});
