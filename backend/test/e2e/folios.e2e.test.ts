import type { INestApplication } from '@nestjs/common';
import { fechaEn } from '@gesthor/dominio';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { AnularMovimiento } from '../../src/modulos/folios/aplicacion/anular-movimiento';
import { CargarConsumo } from '../../src/modulos/folios/aplicacion/cargar-consumo';
import { ConsultarFolio } from '../../src/modulos/folios/aplicacion/consultar-folio';
import { RegistrarPago } from '../../src/modulos/folios/aplicacion/registrar-pago';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { cuentaDe, foliosEnMemoria, pesos, RESERVA } from '../unitarias/folios/folios-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** La cuenta de una reserva por HTTP (#86), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const f = foliosEnMemoria(cuentaDe(hoy), new Date().toISOString());
const RUTA = `/api/v1/reservas/${RESERVA}/folio`;
const conRol = (rol: RolSede) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const ver = (ruta = RUTA) => a.con(a.api.get(ruta), SEDE_1);
const enviar = (que: 'consumos' | 'pagos', cuerpo: object) =>
  a.con(a.api.post(`${RUTA}/${que}`), SEDE_1).send(cuerpo);
const consumo = (n: number) => ({ movimientoId: uuid(n), concepto: 'Agua', monto: '5000.00' });
const pago = (n: number, monto: string, saldoVisto = '540000.00') => ({
  ...{ movimientoId: uuid(n), medio: 'tarjeta', monto, saldoVisto },
});

const anular = (que: 'consumos' | 'pagos', id: string, cuerpo: object = { motivo: 'repetido' }) =>
  enviar(`${que}/${id}/anulacion` as 'pagos', cuerpo);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: ConsultarFolio, useValue: f.consultar },
    { provide: CargarConsumo, useValue: f.cargar },
    { provide: RegistrarPago, useValue: f.pagar },
    { provide: AnularMovimiento, useValue: f.anular },
  ]);
  app = a.app;
});
beforeEach(() => {
  f.movimientos.length = 0;
  f.estado.cuenta = cuentaDe(hoy);
  conRol('recepcion');
});
afterAll(() => app.close());

describe('la cuenta por HTTP', () => {
  it('dice cuánto falta y por qué, sin guardarse en el navegador', async () => {
    await enviar('consumos', consumo(1)).expect(200);
    await enviar('pagos', pago(2, '100000.00', '545000.00')).expect(200);
    const r = await ver().expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({
      noches: [{ fecha: hoy, precio: '180000.00' }, {}, {}],
      penalidad: null,
      movimientos: [
        { id: uuid(1), tipo: 'consumo', monto: '5000.00', concepto: 'Agua', medio: null },
        { id: uuid(2), tipo: 'pago', monto: '100000.00', concepto: null, medio: 'tarjeta' },
      ],
      totales: { alojamiento: '540000.00', consumos: '5000.00', pagos: '100000.00' },
      saldo: '445000.00',
      admiteConsumos: true,
    });
  });

  it('una cancelada muestra lo que cuesta cancelar y no las noches', async () => {
    f.estado.cuenta = cuentaDe(hoy, { cancelacion: { penalidad: pesos(108_000n) } });
    const r = await ver().expect(200);
    expect(r.body).toMatchObject({ noches: [], penalidad: '108000.00', saldo: '108000.00' });
  });

  it('dice qué falla', async () => {
    const corto = await enviar('consumos', { ...consumo(1), concepto: 'A' }).expect(400);
    expect(corto.body).toMatchObject({ codigo: 'folio.concepto_invalido' });
    expect(Object.keys((corto.body as { campos: object }).campos)).toEqual(['concepto']);
    const mucho = await enviar('pagos', pago(1, '600000.00')).expect(409);
    expect(mucho.body).toMatchObject({ codigo: 'folio.pago_mayor_al_saldo' });
    const viejo = await enviar('pagos', pago(1, '1.00', '1.00')).expect(409);
    expect(viejo.body).toMatchObject({ codigo: 'folio.saldo_cambio' });
  });

  it('solo acepta pesos enteros escritos como texto exacto', async () => {
    for (const monto of ['0.00', '-5.00', '5000', '5.50', '05.00', '1e5', 5000, null, ' 5.00']) {
      await enviar('consumos', { ...consumo(1), monto }).expect(400);
      await enviar('pagos', { ...pago(1, '1.00'), monto }).expect(400);
    }
    expect(f.movimientos).toEqual([]);
  });

  it('no acepta datos de más ni otro medio', async () => {
    await enviar('consumos', { ...consumo(1), registradoEn: hoy }).expect(400);
    await enviar('pagos', { ...pago(1, '1.00'), medio: 'cheque' }).expect(400);
  });

  it('una reserva que no es de la sede, o un id mal escrito, es 404', async () => {
    await ver(`/api/v1/reservas/${uuid(9)}/folio`).expect(404);
    await ver('/api/v1/reservas/x/folio').expect(404);
  });

  it.each(['ama-de-llaves', 'mantenimiento', 'contador'] as const)('%s no entra', async (rol) => {
    conRol(rol);
    await ver().expect(403);
    await enviar('consumos', consumo(1)).expect(403);
    await enviar('pagos', pago(1, '1.00')).expect(403);
    await anular('consumos', uuid(1)).expect(403);
    await anular('pagos', uuid(1)).expect(403);
  });

  it('recepción anula consumos; los pagos, el administrador', async () => {
    await enviar('consumos', consumo(1)).expect(200);
    await enviar('pagos', pago(2, '100000.00', '545000.00')).expect(200);
    const r = await anular('consumos', uuid(1)).expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({
      saldo: '440000.00',
      totales: { consumos: '0.00' },
      movimientos: [
        { id: uuid(1), monto: '5000.00', anulacion: null },
        { id: uuid(2) },
        { monto: '-5000.00', anulacion: { anulaId: uuid(1), motivo: 'repetido' } },
      ],
    });
    await anular('pagos', uuid(2)).expect(403);
    conRol('administrador');
    const pagos = await anular('pagos', uuid(2), { motivo: 'medio-equivocado' }).expect(200);
    expect(pagos.body).toMatchObject({ saldo: '540000.00', totales: { pagos: '0.00' } });
    const otra = await anular('pagos', uuid(2)).expect(409);
    expect(otra.body).toMatchObject({ codigo: 'folio.ya_anulado' });
  });

  it('recepción no quita un consumo ya pagado', async () => {
    await enviar('consumos', consumo(1)).expect(200);
    await enviar('pagos', pago(2, '545000.00', '545000.00')).expect(200);
    const r = await anular('consumos', uuid(1)).expect(403);
    expect(r.body).toMatchObject({ codigo: 'folio.anular_pide_autorizacion' });
    conRol('administrador');
    const queda = await anular('consumos', uuid(1)).expect(200);
    expect(queda.body).toMatchObject({ saldo: '-5000.00' });
  });

  it('anular pide un motivo de la lista, y nada más', async () => {
    await enviar('consumos', consumo(1)).expect(200);
    for (const cuerpo of [
      ...[{}, { motivo: null }, { motivo: 'porque sí' }, { motivo: 'medio-equivocado' }],
      { motivo: 'repetido', monto: '1.00' },
    ]) {
      await anular('consumos', uuid(1), cuerpo).expect(400);
    }
    await anular('consumos', 'x').expect(404);
    await anular('consumos', uuid(9)).expect(404);
    expect(f.movimientos).toHaveLength(1);
  });

  it('con PIN agrega consumos, pero cobrar y anular piden la contraseña', async () => {
    conRol('administrador');
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    await enviar('consumos', consumo(1)).expect(200);
    for (const r of [
      await enviar('pagos', pago(2, '1.00', '545000.00')).expect(403),
      await anular('consumos', uuid(1)).expect(403),
      await anular('pagos', uuid(9)).expect(403),
    ]) {
      expect(r.body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
    }
    conPin.mockRestore();
    expect(f.movimientos).toHaveLength(1);
  });
});
