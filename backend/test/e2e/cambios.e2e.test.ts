import type { INestApplication } from '@nestjs/common';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { CambiarEstadia } from '../../src/modulos/reservas/aplicacion/cambiar-estadia';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { cambiosEnMemoria } from '../unitarias/reservas/cambios-en-memoria';
import { ANA, quien, sedeEnMemoria, uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Mover una reserva y cambiarle las fechas por HTTP (#85), con la sede en memoria: Doble a $ 180.000. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const dia = (n: number) => sumarDias(hoy, n);
const sede = sedeEnMemoria(undefined, new Date().toISOString());
const [ID, H101, H102] = [uuid(7001), uuid(101), uuid(102)];
const LUGAR = { habitacionId: H101, entrada: dia(10), salida: dia(12) };
const conRol = (rol: 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const ruta = (id: string) => `/api/v1/reservas/${id}`;
const cotizar = (cambio: object = {}, id = ID) =>
  a.con(a.api.get(`${ruta(id)}/cambio`), SEDE_1).query({ ...LUGAR, ...cambio });
const cambiar = (cambio: object = {}, id = ID) =>
  a
    .con(a.api.put(`${ruta(id)}/estadia`), SEDE_1)
    .send({ ...LUGAR, versionVista: 1, totalVisto: null, ...cambio });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: CambiarEstadia, useValue: cambiosEnMemoria(sede) },
  ]);
  app = a.app;
  const r = await sede.crear.ejecutar(quien, {
    ...{
      reservaId: ID,
      tipoId: uuid(1),
      ...LUGAR,
      personas: 2,
      huespedId: ANA,
      planId: null,
      companiaId: null,
    },
    totalVisto: '360000.00',
  });
  expect(r.ok).toBe(true);
  conRol('recepcion');
});
afterAll(() => app.close());

describe('cambiar una reserva por HTTP', () => {
  it('dice cómo quedaría y no guarda nada', async () => {
    const r = await cotizar({ salida: dia(13) }).expect(200);
    expect(r.body).toEqual({
      ...{ totalAntes: '360000.00', total: '540000.00', agregadas: 1, quitadas: 0 },
      ...{ otroTipo: false, gratisHasta: { fecha: dia(9), hora: '15:00' }, cancelarCuesta: false },
    });
    expect(r.headers['cache-control']).toContain('no-store');
    expect(sede.reservas[0]?.salida).toBe(dia(12));
  });

  it('datos raros, 400; un id que no existe o no es un id, el mismo 404', async () => {
    for (const malo of [
      { habitacionId: '101' },
      { salida: 'mañana' },
      { versionVista: 0 },
      { versionVista: '1' },
      { totalVisto: 360000 },
      { total: '1.00' },
    ]) {
      await cambiar(malo).expect(400);
    }
    await cotizar({ salida: dia(10) }).expect(400);
    for (const id of [uuid(9999), 'x']) {
      await cotizar({}, id).expect(404);
      await cambiar({}, id).expect(404);
    }
  });

  it('los demás roles, no', async () => {
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await cotizar().expect(403);
      await cambiar({ habitacionId: H102 }).expect(403);
    }
    conRol('recepcion');
  });

  it('con PIN la mueve, pero bajar el total pide la contraseña', async () => {
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    const r = await cambiar({ salida: dia(11), totalVisto: '180000.00' }).expect(403);
    expect(r.body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
    const movida = await cambiar({ habitacionId: H102.toUpperCase() }).expect(200);
    expect(movida.body).toMatchObject({ reservaId: ID, total: '360000.00', huesped: 'Ana Pérez' });
    conPin.mockRestore();
  });

  it('con otro total o una versión vieja, 409; repetir lo que ya quedó, 200', async () => {
    const vieja = await cambiar({ salida: dia(13), totalVisto: '540000.00' }).expect(409);
    expect(vieja.body).toMatchObject({ codigo: 'reserva.cambio_entretanto' });
    const nueva = { habitacionId: H102, salida: dia(13), versionVista: 2 };
    const mal = await cambiar({ ...nueva, totalVisto: '1.00' }).expect(409);
    expect(mal.body).toMatchObject({ codigo: 'reserva.precio_cambio' });
    const bien = { ...nueva, totalVisto: '540000.00' };
    const r = await cambiar(bien).expect(200);
    expect((await cambiar(bien).expect(200)).body).toEqual(r.body);
  });
});
