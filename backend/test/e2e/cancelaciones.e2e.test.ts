import type { INestApplication } from '@nestjs/common';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { CancelarReserva } from '../../src/modulos/reservas/aplicacion/cancelar-reserva';
import { ConsultarReservas } from '../../src/modulos/reservas/aplicacion/consultar-reservas';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { ANA, quien, sedeEnMemoria, uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Cancelar por HTTP (#95), con la sede en memoria. Gratis hasta un día antes. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const RUTA = '/api/v1/reservas';
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const sede = sedeEnMemoria(undefined, new Date().toISOString());
const [LEJANA, DE_HOY] = [uuid(7001), uuid(7002)];
const conRol = (rol: 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const costo = (id: string) => a.con(a.api.get(`${RUTA}/${id}/cancelacion`), SEDE_1);
const cancelar = (id: string, cuerpo: object) =>
  a.con(a.api.post(`${RUTA}/${id}/cancelacion`), SEDE_1).send(cuerpo);
const buscar = (numero: string) => a.con(a.api.get(`${RUTA}/numero/${numero}`), SEDE_1);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: CancelarReserva, useValue: sede.cancelar },
    { provide: ConsultarReservas, useValue: sede.ultimas },
  ]);
  app = a.app;
  for (const [reservaId, desde] of [
    [LEJANA, 10],
    [DE_HOY, 0],
  ] as const) {
    const r = await sede.crear.ejecutar(quien, {
      ...{ reservaId, tipoId: uuid(1), entrada: sumarDias(hoy, desde) },
      ...{
        salida: sumarDias(hoy, desde + 2),
        personas: 2,
        huespedId: ANA,
        planId: null,
        companiaId: null,
        habitacionId: null,
      },
      totalVisto: '360000.00',
    });
    expect(r.ok).toBe(true);
  }
  conRol('recepcion');
});
afterAll(() => app.close());

describe('cancelar por HTTP', () => {
  it('dice cuánto cuesta y hasta cuándo es gratis', async () => {
    const r = await costo(DE_HOY).expect(200);
    expect(r.body).toEqual({
      gratisHasta: { fecha: sumarDias(hoy, -1), hora: '15:00' },
      nuncaGratis: false,
      opciones: [
        { motivo: 'huesped', penalidad: '72000.00' },
        { motivo: 'hotel', penalidad: '0.00' },
      ],
    });
    expect(r.headers['cache-control']).toContain('no-store');
  });

  it('cancela con el valor que se dijo; repetir da lo mismo y otro motivo, 409', async () => {
    const mal = await cancelar(DE_HOY, { motivo: 'huesped', penalidadVista: '0.00' }).expect(409);
    expect(mal.body).toMatchObject({ codigo: 'reserva.penalidad_cambio' });
    const bien = { motivo: 'huesped', penalidadVista: '72000.00' };
    const r = await cancelar(DE_HOY, bien).expect(200);
    expect(r.body).toMatchObject({
      reservaId: DE_HOY,
      cancelacion: { motivo: 'huesped', penalidad: '72000.00' },
      cancelable: [],
    });
    expect((await cancelar(DE_HOY.toUpperCase(), bien).expect(200)).body).toEqual(r.body);
    await cancelar(DE_HOY, { motivo: 'hotel', penalidadVista: '0.00' }).expect(409);
    await costo(DE_HOY).expect(409);
  });

  it('se encuentra por su número; lo que no puede ser un número, 404', async () => {
    expect((await buscar('1001').expect(200)).body).toMatchObject({ reservaId: LEJANA });
    for (const numero of ['999999', '0', '-1', '1e3', 'abc', '99999999999', '%20']) {
      const r = await buscar(numero).expect(404);
      expect(r.body).toMatchObject({ codigo: 'reserva.no_encontrada' });
    }
  });

  it('un id que no existe o no es un id da el mismo 404; un cuerpo raro, 400', async () => {
    for (const id of [uuid(9999), 'x', '1001']) {
      await costo(id).expect(404);
    }
    await cancelar('x', { motivo: 'huesped', penalidadVista: '0.00' }).expect(404);
    for (const cuerpo of [
      { motivo: 'otro', penalidadVista: '0.00' },
      { motivo: 'huesped' },
      { motivo: 'huesped', penalidadVista: '0.00', penalidad: '0.00' },
    ]) {
      await cancelar(LEJANA, cuerpo).expect(400);
    }
  });

  it('con PIN se cancela lo del huésped, pero no sin cobro, y no se ve lo ya cancelado', async () => {
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    const r = await cancelar(LEJANA, { motivo: 'hotel', penalidadVista: '0.00' }).expect(403);
    expect(r.body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
    expect((await buscar('1001').expect(200)).body).toMatchObject({ cancelacion: null });
    await cancelar(LEJANA, { motivo: 'huesped', penalidadVista: '0.00' }).expect(200);
    await buscar('1001').expect(404);
    conPin.mockRestore();
    await buscar('1001').expect(200);
  });

  it('los demás roles, no', async () => {
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await costo(LEJANA).expect(403);
      await cancelar(LEJANA, { motivo: 'huesped', penalidadVista: '0.00' }).expect(403);
      await buscar('1001').expect(403);
    }
    conRol('recepcion');
  });
});
