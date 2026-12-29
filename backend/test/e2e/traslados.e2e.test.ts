import type { INestApplication } from '@nestjs/common';
import { fechaEn } from '@gesthor/dominio';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { ConsultarCartera } from '../../src/modulos/folios/aplicacion/consultar-cartera';
import { ConsultarTraslados } from '../../src/modulos/folios/aplicacion/consultar-traslados';
import { DeshacerTraslado } from '../../src/modulos/folios/aplicacion/deshacer-traslado';
import { TrasladarSaldo } from '../../src/modulos/folios/aplicacion/trasladar-saldo';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { cuentaDe, foliosEnMemoria, pesos, RESERVA } from '../unitarias/folios/folios-en-memoria';
import { ANA, uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Pasar una cuenta a una empresa y ver lo que debe, por HTTP (#101). */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
/** Si quien se aloja aceptó que se diga por cuál empresa viene. */
let cubre = true;
const ANDINOS = uuid(700);
const empresa = { companiaId: ANDINOS, razonSocial: 'Andinos', nit: '900373913-4' };
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const f = foliosEnMemoria(cuentaDe(hoy, { companiaId: ANDINOS }), new Date().toISOString());
const RENGLON = {
  ...{ id: uuid(1), sedeId: SEDE_1, reservaId: RESERVA, cuenta: 1, monto: pesos(1_000n) },
  ...{ registradoEn: new Date('2026-12-22T17:00:00.123Z'), registradoPor: uuid(5) },
  deshecho: {
    ...{ en: new Date('2026-12-23T17:00:00Z'), por: uuid(6) },
    motivo: 'empresa-no-acepta' as const,
  },
};
const deCompania = vi.fn(() =>
  Promise.resolve({
    renglones: Array.from({ length: 51 }, () => RENGLON),
    ...{ saldo: pesos(51_000n), saldoDelHotel: pesos(60_000n) },
  }),
);
const conRol = (rol: RolSede) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const FOLIO = `/api/v1/reservas/${RESERVA}/folio`;
const ver = (ruta: string) => a.con(a.api.get(ruta), SEDE_1);
const enviar = (que: string, cuerpo: object) =>
  a.con(a.api.post(`${FOLIO}/traslados${que}`), SEDE_1).send(cuerpo);
const pedido = (cambio: object = {}) => ({
  ...{ trasladoId: uuid(1), cuenta: 1, companiaId: ANDINOS, saldoVisto: '540000.00', ...cambio },
});

beforeAll(async () => {
  const nombres = { leer: () => Promise.resolve(new Map([[ANDINOS, 'Andinos']])) };
  const leer = (_: unknown, id: string) =>
    Promise.resolve(id === ANDINOS ? { ...empresa, archivada: false, credito: null } : null);
  a = await armarAutorizacion([], () => [
    { provide: TrasladarSaldo, useValue: f.trasladar },
    { provide: DeshacerTraslado, useValue: f.deshacer },
    {
      provide: ConsultarTraslados,
      useValue: new ConsultarTraslados(
        f.repositorio,
        { leer: () => Promise.resolve({ ...empresa, archivada: false }) },
        { leer: () => Promise.resolve(new Set([ANDINOS])) },
        nombres,
        { leer: () => Promise.resolve(new Map([[ANA, { cubreCompania: cubre }]])) },
        { ahora: () => new Date() },
      ),
    },
    {
      provide: ConsultarCartera,
      useValue: new ConsultarCartera(
        {
          saldos: () => Promise.resolve([{ companiaId: ANDINOS, saldo: pesos(51_000n) }]),
          deCompania,
        },
        { leer },
        nombres,
        {
          leer: () =>
            Promise.resolve(new Map([[RESERVA, { numero: 1001, entrada: hoy, salida: hoy }]])),
        },
        {
          leer: () =>
            Promise.resolve({
              personas: [{ miembroId: MIEMBRO, cuentaId: uuid(5), nombre: 'Rosa' }],
            }),
        },
      ),
    },
  ]);
  app = a.app;
});
beforeEach(() => {
  f.traslados.length = 0;
  f.empresas.set(ANDINOS, {
    ...{ archivada: false, deuda: pesos(0n), credito: { plazoDias: 30, cupo: null } },
  });
  conRol('recepcion');
});
afterAll(() => app.close());

describe('pasar la cuenta a la empresa por HTTP', () => {
  it('recepción la pasa; deshacerlo es de quien puede anular pagos', async () => {
    const r = await enviar('', pedido()).expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({
      ...{ saldo: '0.00', totales: { trasladado: '540000.00', pagos: '0.00' }, movimientos: [] },
    });
    const vista = await ver(`${FOLIO}/traslados`).expect(200);
    expect(vista.body).toMatchObject({
      ...{ empresa: { ...empresa, conCredito: true }, desde: null },
      traslados: [{ id: uuid(1), razonSocial: 'Andinos', monto: '540000.00', anulacion: null }],
    });
    // Cuánto se le fía no es asunto de recepción.
    expect(JSON.stringify(vista.body)).not.toMatch(/plazo|cupo/);

    const deshacer = () => enviar(`/${uuid(1)}/anulacion`, { motivo: 'empresa-no-acepta' });
    await deshacer().expect(403);
    conRol('administrador');
    expect((await deshacer().expect(200)).body).toMatchObject({ saldo: '540000.00' });
  });

  it('si el huésped retiró su permiso, no se dice cuál empresa, y aun así se le pasa', async () => {
    cubre = false;
    const previa = await ver(`${FOLIO}/traslados`).expect(200);
    const oculta = { companiaId: null, razonSocial: null };
    expect(previa.body).toMatchObject({
      empresa: { ...oculta, nit: null, archivada: false, conCredito: true },
    });
    const r = await enviar('', pedido({ companiaId: null })).expect(200);
    const vista = await ver(`${FOLIO}/traslados`).expect(200);
    expect(vista.body).toMatchObject({ traslados: [oculta] });
    const todo = JSON.stringify([previa.body, r.body, vista.body]);
    for (const dato of [ANDINOS, 'Andinos', empresa.nit]) expect(todo).not.toContain(dato);
    cubre = true;
  });

  it.each([
    ['folio.saldo_cambio', { saldoVisto: '1.00' }],
    ['folio.empresa_distinta', { companiaId: uuid(701) }],
    ['folio.nada_por_pasar', { cuenta: 2 }],
  ])('%s: 409', async (codigo, cambio) => {
    expect((await enviar('', pedido(cambio)).expect(409)).body).toMatchObject({ codigo });
  });

  it.each([
    ...['-1.00', '0.00', '1.50', '1', 1, undefined].map((saldoVisto) => ({ saldoVisto })),
    ...[0, 6, '1', undefined].map((cuenta) => ({ cuenta })),
    ...[{ companiaId: 'x' }, { companiaId: undefined }, { trasladoId: 'x' }, { monto: '1.00' }],
  ])('%j: 400', async (cambio) => {
    await enviar('', pedido(cambio)).expect(400);
    expect(f.traslados).toHaveLength(0);
  });

  it('con PIN no se pasa ni se ve la empresa', async () => {
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    await enviar('', pedido()).expect(403);
    await ver(`${FOLIO}/traslados`).expect(403);
    conPin.mockRestore();
  });
});

describe('lo que deben las empresas por HTTP', () => {
  it('el contador lo ve, por páginas y sin quién se alojó; recepción no', async () => {
    await ver('/api/v1/cartera').expect(403);
    await ver(`/api/v1/cartera/${ANDINOS}`).expect(403);
    conRol('contador');
    const lista = await ver('/api/v1/cartera').expect(200);
    expect(lista.body).toEqual({
      ...{ empresas: [{ companiaId: ANDINOS, razonSocial: 'Andinos', saldo: '51000.00' }] },
      hayMas: false,
    });
    const r = await ver(`/api/v1/cartera/${ANDINOS}`).expect(200);
    const { cuentas, siguiente, ...cabeza } = r.body as { cuentas: object[]; siguiente: string };
    expect(cabeza).toMatchObject({ saldo: '51000.00', enOtrasSedes: '9000.00', credito: null });
    expect(cuentas).toHaveLength(50);
    expect(cuentas[0]).toMatchObject({
      ...{ numero: 1001, monto: '1000.00', porQuien: 'Rosa' },
      deshecho: { porQuien: null, motivo: 'empresa-no-acepta' },
    });
    expect(JSON.stringify(r.body)).not.toContain('huesped');
    expect(r.headers['cache-control']).toContain('no-store');
    await ver(`/api/v1/cartera/${ANDINOS}?cursor=${siguiente}`).expect(200);
    expect(deCompania).toHaveBeenLastCalledWith(expect.anything(), ANDINOS, {
      ...{ cuantos: 51, despuesDe: { registradoEn: RENGLON.registradoEn, id: uuid(1) } },
    });
  });

  it('un cursor inventado es 400, y una empresa que no existe, 404', async () => {
    conRol('contador');
    const falso = Buffer.from('{"e":"2026-01-01T00:00:00.000Z","i":"1"}').toString('base64url');
    for (const c of ['x', falso, 'a'.repeat(300), `${falso}&x=1`]) {
      await ver(`/api/v1/cartera/${ANDINOS}?cursor=${c}`).expect(400);
    }
    for (const id of [uuid(9), 'x']) await ver(`/api/v1/cartera/${id}`).expect(404);
  });
});
