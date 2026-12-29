import type { INestApplication } from '@nestjs/common';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { ConsultarCalendario } from '../../src/modulos/reservas/aplicacion/consultar-calendario';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import {
  calendarioEnMemoria,
  estadia,
  habitacion,
} from '../unitarias/reservas/calendario-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** GET /calendario sobre HTTP (#85), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const [entrada, salida] = [hoy, sumarDias(hoy, 2)];
const sede = calendarioEnMemoria(
  [habitacion(101)],
  [estadia(1001, 101, entrada, salida)],
  new Date().toISOString(),
);
type Rol = 'administrador' | 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador';
const conRol = (rol: Rol) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const pedir = (consulta = '') => a.con(a.api.get(`/api/v1/calendario${consulta}`), SEDE_1);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: ConsultarCalendario, useValue: sede.consultar },
  ]);
  app = a.app;
});
afterAll(() => app.close());

describe('calendario por HTTP', () => {
  it('administrador y recepción lo ven, completo y sin guardarse', async () => {
    for (const rol of ['administrador', 'recepcion'] as const) {
      conRol(rol);
      const r = await pedir().expect(200);
      expect(r.body).toEqual({
        hoy,
        desde: hoy,
        hasta: sumarDias(hoy, 14),
        pisos: [],
        tipos: [{ tipoId: uuid(1), nombre: 'Doble', capacidad: 2 }],
        habitaciones: [
          {
            ...habitacion(101),
            estadias: [
              {
                ...{
                  reservaId: uuid(6001),
                  numero: 1001,
                  huesped: 'Ana Pérez',
                  alojado: false,
                  yaSalio: false,
                  habitacionDesde: null,
                  grupo: null,
                },
                ...{ entrada, salida, version: 1, personas: 2, tipoVendidoId: null },
              },
            ],
            apartadas: [],
            dejadas: [],
          },
        ],
      });
      expect(r.headers['cache-control']).toContain('no-store');
    }
  });

  it('los demás roles y quien no entró, no', async () => {
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await pedir().expect(403);
    }
    await a.api.get('/api/v1/calendario').expect(401);
  });

  it('con PIN, solo los días del turno', async () => {
    conRol('recepcion');
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    await pedir(`?desde=${sumarDias(hoy, -1)}`).expect(200);
    // Las llegadas del día (#88): sin fecha, la pone el servidor.
    const delDia = await pedir('?noches=1').expect(200);
    expect(delDia.body).toMatchObject({ hoy, desde: hoy, hasta: sumarDias(hoy, 1) });
    const r = await pedir(`?desde=${sumarDias(hoy, 1)}`).expect(403);
    expect(r.body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
    conPin.mockRestore();
  });

  it('explica qué rango sirve y no acepta nada más', async () => {
    conRol('recepcion');
    const r = await pedir('?desde=2020-01-01').expect(400);
    expect(r.body).toMatchObject({ codigo: 'calendario.rango_invalido' });
    for (const mala of ['?noches=0', '?noches=32', '?noches=1e1', '?noches=-3', '?sede=x']) {
      await pedir(mala).expect(400);
    }
    await pedir('?desde=a&desde=b').expect(400);
  });
});
