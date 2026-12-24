import type { INestApplication } from '@nestjs/common';
import { fechaEn } from '@gesthor/dominio';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { AnularMovimiento } from '../../src/modulos/folios/aplicacion/anular-movimiento';
import { RegistrarDevolucion } from '../../src/modulos/folios/aplicacion/registrar-devolucion';
import { RegistrarPago } from '../../src/modulos/folios/aplicacion/registrar-pago';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { cuentaDe, foliosEnMemoria, pesos, RESERVA } from '../unitarias/folios/folios-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Devolver dinero por HTTP (#236), con la sede en memoria. */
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
const devolucion = (cambio: object = {}) => ({
  ...{ movimientoId: uuid(2), medio: 'efectivo', cuenta: 1 },
  ...{ monto: '432000.00', aFavorVisto: '432000.00', ...cambio },
});

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: RegistrarPago, useValue: f.pagar },
    { provide: RegistrarDevolucion, useValue: f.devolver },
    { provide: AnularMovimiento, useValue: f.anular },
  ]);
  app = a.app;
});
/** Pagó todo y canceló: tiene $ 432.000 a favor. */
beforeEach(async () => {
  f.movimientos.length = 0;
  f.estado.cuenta = cuentaDe(hoy);
  conRol('recepcion');
  const pago = { movimientoId: uuid(1), medio: 'nequi', monto: '540000.00' };
  await enviar('pagos', { ...pago, saldoVisto: '540000.00' }).expect(200);
  conRol('administrador');
  f.estado.cuenta = cuentaDe(hoy, { cancelacion: { penalidad: pesos(108_000n) } });
});
afterAll(() => app.close());

describe('devolver por HTTP', () => {
  it('es un pago en contra que no anula a nadie: la app anterior lo sabe leer', async () => {
    const r = await enviar('devoluciones', devolucion()).expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({
      ...{ saldo: '0.00', totales: { pagos: '108000.00' }, cuentas: [{ saldo: '0.00' }] },
      movimientos: [{}, { tipo: 'pago', monto: '-432000.00', medio: 'efectivo', anulacion: null }],
    });
    await enviar('devoluciones', devolucion()).expect(200);
    expect(f.movimientos).toHaveLength(2);
  });

  it('de más o con la pantalla vieja: 409, y dice cuál', async () => {
    const mucho = await enviar('devoluciones', devolucion({ monto: '432001.00' })).expect(409);
    expect(mucho.body).toMatchObject({ codigo: 'folio.devolucion_mayor_a_favor' });
    const vieja = await enviar('devoluciones', devolucion({ aFavorVisto: '1.00' })).expect(409);
    expect(vieja.body).toMatchObject({ codigo: 'folio.a_favor_cambio' });
  });

  it.each([
    ...['-1.00', '0.00', '1.50', '1', 1].map((monto) => ({ monto })),
    ...['-432000.00', undefined].map((aFavorVisto) => ({ aFavorVisto })),
    ...[0, 6, '1', undefined].map((cuenta) => ({ cuenta })),
    ...[{ medio: 'cheque' }, { motivo: 'x' }],
  ])('%j: 400', async (cambio) => {
    await enviar('devoluciones', devolucion(cambio)).expect(400);
    expect(f.movimientos).toHaveLength(1);
  });

  it('una reserva que no está es 404; quien no lleva la cuenta, 403', async () => {
    await enviar('devoluciones', devolucion(), uuid(9)).expect(404);
    conRol('contador');
    await enviar('devoluciones', devolucion()).expect(403);
  });

  it('desde el día de entrada, recepción ni la registra ni la anula', async () => {
    conRol('recepcion');
    const sola = await enviar('devoluciones', devolucion()).expect(403);
    expect(sola.body).toMatchObject({ codigo: 'folio.devolver_pide_autorizacion' });
    conRol('administrador');
    await enviar('devoluciones', devolucion()).expect(200);
    conRol('recepcion');
    const anular = () => enviar(`pagos/${uuid(2)}/anulacion`, { motivo: 'no-recibido' });
    await anular().expect(403);
    conRol('administrador');
    const r = await anular().expect(200);
    expect(r.body).toMatchObject({ saldo: '-432000.00' });
  });

  it('con PIN pide la contraseña', async () => {
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    const r = await enviar('devoluciones', devolucion()).expect(403);
    expect(r.body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
    conPin.mockRestore();
  });
});
