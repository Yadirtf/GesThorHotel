import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { AnularPagoCompania } from '../../src/modulos/folios/aplicacion/anular-pago-compania';
import { RegistrarPagoCompania } from '../../src/modulos/folios/aplicacion/registrar-pago-compania';
import { esquemaPagoCompania } from '../../src/modulos/folios/presentacion/esquemas-pagos-compania';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { ANDINOS, OTRA } from '../unitarias/folios/apoyo-trasladar';
import { pagosEnMemoria } from '../unitarias/folios/pagos-compania-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Anotar y anular lo que paga una empresa, por HTTP (#101). */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const m = pagosEnMemoria();
const conRol = (rol: RolSede) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const enviar = (cuerpo: object, que = '', empresa = ANDINOS) =>
  a.con(a.api.post(`/api/v1/cartera/${empresa}/pagos${que}`), SEDE_1).send(cuerpo);
const pago = (cambio: object = {}) => ({
  ...{ clase: 'pago', pagoId: uuid(1), monto: '40000.00', saldoVisto: '540000.00' },
  ...{ medio: 'nequi', ...cambio },
});
const retuvo = (cambio: object = {}) => ({
  ...pago({ medio: undefined }),
  ...{ clase: 'retencion', retencion: 'retefuente', ...cambio },
});

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: RegistrarPagoCompania, useValue: m.registrar },
    { provide: AnularPagoCompania, useValue: m.anular },
  ]);
  app = a.app;
});
beforeEach(() => {
  m.pagos.length = 0;
  m.suyos.clear();
  conRol('administrador');
});
afterAll(() => app.close());

describe('lo que pagan las empresas por HTTP', () => {
  it('se anota y se anula, y solo dice cuánto queda en la sede', async () => {
    const r = await enviar(pago()).expect(200);
    expect(r.body).toEqual({ saldoEnSede: '500000.00' });
    expect(r.headers['cache-control']).toContain('no-store');
    const otro = retuvo({ pagoId: uuid(2), saldoVisto: '500000.00' });
    expect((await enviar(otro).expect(200)).body).toEqual({ saldoEnSede: '460000.00' });
    const anulado = await enviar({ motivo: 'no-recibido' }, `/${uuid(1)}/anulacion`).expect(200);
    expect(anulado.body).toEqual({ saldoEnSede: '500000.00' });
  });

  it.each<RolSede>(['recepcion', 'contador', 'ama-de-llaves', 'mantenimiento'])(
    '%s no anota ni anula',
    async (rol) => {
      conRol(rol);
      await enviar(pago()).expect(403);
      await enviar({ motivo: 'repetido' }, `/${uuid(1)}/anulacion`).expect(403);
      expect(m.pagos).toHaveLength(0);
    },
  );

  it('el administrador no anula lo que recibió en su caja', async () => {
    await enviar(pago()).expect(200);
    m.suyos.add(uuid(1));
    const r = await enviar({ motivo: 'repetido' }, `/${uuid(1)}/anulacion`).expect(403);
    expect(r.body).toMatchObject({ codigo: 'folio.anular_propio' });
  });

  it.each([
    [404, 'folio.empresa_no_encontrada', pago(), '', OTRA],
    [404, 'folio.empresa_no_encontrada', pago(), '', 'x'],
    [404, 'folio.pago_no_encontrado', { motivo: 'repetido' }, `/${uuid(9)}/anulacion`, ANDINOS],
    [404, 'folio.pago_no_encontrado', { motivo: 'repetido' }, '/x/anulacion', ANDINOS],
    [409, 'folio.deuda_cambio', pago({ saldoVisto: '1.00' }), '', ANDINOS],
    [409, 'folio.pago_mayor_a_la_deuda', pago({ monto: '540001.00' }), '', ANDINOS],
    [409, 'folio.retencion_excesiva', retuvo({ monto: '81001.00' }), '', ANDINOS],
  ])('%d %s', async (estado, codigo, cuerpo, que, empresa) => {
    expect((await enviar(cuerpo, que, empresa).expect(estado)).body).toMatchObject({ codigo });
    expect(m.pagos).toHaveLength(0);
  });

  // Con el esquema y no por HTTP: la ruta acepta 20 por minuto.
  it.each([
    ...['-1.00', '0.00', '1.50', '1', 1, '1000000000000.00', undefined].map((v) => ({ monto: v })),
    ...[{ saldoVisto: undefined }, { pagoId: 'x' }, { clase: 'otra' }, { clase: undefined }],
    ...[{ medio: 'cheque' }, { medio: undefined }, { retencion: 'reteica' }, { turnoId: uuid(4) }],
  ])('%j no se acepta', (cambio) => {
    expect(esquemaPagoCompania.safeParse(pago()).success).toBe(true);
    expect(esquemaPagoCompania.safeParse(pago(cambio)).success).toBe(false);
  });

  it('una retención no trae forma de pago, y el motivo tiene que ser de la lista', async () => {
    await enviar(retuvo({ medio: 'nequi' })).expect(400);
    await enviar(pago()).expect(200);
    const anular = (motivo?: string) => enviar({ motivo }, `/${uuid(1)}/anulacion`);
    for (const motivo of [undefined, 'x', 'impuesto-equivocado']) await anular(motivo).expect(400);
    expect(m.pagos).toHaveLength(1);
  });

  it('con PIN no se anota ni se anula', async () => {
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    await enviar(pago()).expect(403);
    await enviar({ motivo: 'repetido' }, `/${uuid(1)}/anulacion`).expect(403);
    conPin.mockRestore();
  });
});
