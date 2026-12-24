import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { ApartarHabitaciones } from '../../src/modulos/reservas/aplicacion/apartar-habitaciones';
import { CambiarApartadas } from '../../src/modulos/reservas/aplicacion/cambiar-apartadas';
import { ConsultarGrupos } from '../../src/modulos/reservas/aplicacion/consultar-grupos';
import { VenderGrupo } from '../../src/modulos/reservas/aplicacion/vender-grupo';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { gruposEnMemoria } from '../unitarias/reservas/grupos-en-memoria';
import { ANDINOS } from '../unitarias/reservas/a-quien-en-memoria';
import { ANA, uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Rutas de lo apartado sobre HTTP (#93), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const memoria = gruposEnMemoria();

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: ApartarHabitaciones, useValue: memoria.apartar },
    { provide: CambiarApartadas, useValue: memoria.cambiarApartadas },
    { provide: VenderGrupo, useValue: memoria.vender },
    { provide: ConsultarGrupos, useValue: memoria.consultar },
  ]);
  app = a.app;
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'recepcion' }],
  });
});
afterAll(() => app.close());

const pedir = (metodo: 'post' | 'put', ruta = '', cuerpo?: object) =>
  a.con(a.api[metodo](`/api/v1/bloqueos${ruta}`), SEDE_1).send(cuerpo);
const pedido = (cambios: object = {}) => ({
  ...{ bloqueoId: uuid(900), grupoId: uuid(700), responsableId: ANA },
  ...{ entrada: '2027-01-10', salida: '2027-01-12', hasta: '2027-01-03' },
  habitaciones: [{ tipoId: uuid(1), cuantas: 2 }],
  ...cambios,
});
const plazo = (hasta: string, hastaVista: string) => ({ hasta, hastaVista });

describe('apartar por HTTP', () => {
  it('recepción aparta, cambia la fecha y libera; cada una devuelve el grupo', async () => {
    const lote = { bloqueoId: uuid(900), entrada: '2027-01-10', salida: '2027-01-12' };
    const habitaciones = [{ tipo: 'Doble', cuantas: 2 }];
    const creado = await pedir('post', '', pedido()).expect(201);
    expect(creado.body).toMatchObject({
      ...{ grupoId: uuid(700), numero: 1, reservas: [], total: '0.00' },
      apartadas: [{ ...lote, hasta: '2027-01-03', habitaciones }],
    });
    const cambiado = await pedir(
      'put',
      `/${uuid(900)}/plazo`,
      plazo('2027-01-06', '2027-01-03'),
    ).expect(200);
    expect(cambiado.body).toMatchObject({ apartadas: [{ hasta: '2027-01-06' }] });
    const pisado = await pedir('put', `/${uuid(900)}/plazo`, plazo('2027-01-07', '2027-01-03'));
    expect([pisado.status, pisado.body]).toMatchObject([
      409,
      { codigo: 'bloqueo.cambio_entretanto' },
    ]);
    const libre = await pedir('post', `/${uuid(900)}/liberacion`).expect(200);
    expect(libre.body).toMatchObject({ apartadas: [] });
    for (const r of [creado, cambiado, libre]) {
      expect(r.headers['cache-control']).toContain('no-store');
    }
  });

  it('confirmar una parte la vuelve reserva y deja apartada la otra', async () => {
    const [bloqueoId, grupoId] = [uuid(902), uuid(702)];
    await pedir('post', '', pedido({ bloqueoId, grupoId })).expect(201);
    const confirmar = (cambios: object) =>
      a.con(a.api.post(`/api/v1/grupos/${grupoId}/reservas`), SEDE_1).send({
        ...{ bloqueoId, entrada: '2027-01-10', salida: '2027-01-12', planId: null },
        habitaciones: [{ reservaId: uuid(820), tipoId: uuid(1), personas: 2 }],
        ...{ totalVisto: '360000.00', ...cambios },
      });
    await confirmar({ bloqueoId: 'no-es-un-id' }).expect(400);
    const ajeno = await confirmar({ bloqueoId: uuid(999) }).expect(404);
    expect(ajeno.body).toMatchObject({ codigo: 'bloqueo.no_encontrado' });
    const r = await confirmar({}).expect(201);
    expect(r.body).toMatchObject({
      reservas: [{ tipo: 'Doble' }],
      apartadas: [{ bloqueoId, habitaciones: [{ tipoId: uuid(1), tipo: 'Doble', cuantas: 1 }] }],
    });
    await pedir('post', `/${bloqueoId}/liberacion`).expect(200);
    const tarde = await confirmar({
      habitaciones: [{ reservaId: uuid(821), tipoId: uuid(1), personas: 2 }],
    }).expect(409);
    expect(tarde.body).toMatchObject({ codigo: 'bloqueo.ya_liberado' });
  });

  it.each([
    ['ninguna habitación', { habitaciones: [] }],
    ['cero de un tipo', { habitaciones: [{ tipoId: uuid(1), cuantas: 0 }] }],
    ['más de 50 en total', { habitaciones: [1, 2].map((n) => ({ tipoId: uuid(n), cuantas: 30 })) }],
    ['un tipo dos veces', { habitaciones: [1, 1].map((n) => ({ tipoId: uuid(n), cuantas: 1 })) }],
    ['más de 31 noches', { salida: '2027-02-11' }],
    ['una fecha que pasa de la entrada', { hasta: '2027-01-11' }],
    ['un dato de más', { nombre: 'Matrimonio Pérez' }],
  ])('rechaza %s', async (_, cambios) => {
    await pedir(
      'post',
      '',
      pedido({ bloqueoId: uuid(901), grupoId: uuid(701), ...cambios }),
    ).expect(400);
  });

  it('responde una persona o una empresa, no las dos', async () => {
    const r = await pedir('post', '', pedido({ grupoId: uuid(701), companiaId: ANDINOS }));
    expect([r.status, JSON.stringify(r.body)]).toEqual([
      400,
      expect.stringContaining('companiaId'),
    ]);
  });

  it('lo que no existe es 404, también con un id que no lo es', async () => {
    for (const id of [uuid(999), 'no-es-un-id']) {
      const r = await pedir('post', `/${id}/liberacion`).expect(404);
      expect(r.body).toMatchObject({ codigo: 'bloqueo.no_encontrado' });
    }
  });

  it('con PIN no se aparta, ni se cambia la fecha, ni se libera', async () => {
    const autenticar = app.get(AutenticarAcceso);
    const original = autenticar.ejecutar.bind(autenticar);
    const conPin = vi.spyOn(autenticar, 'ejecutar').mockImplementation(async (token) => {
      const sesion = await original(token);
      return sesion && { ...sesion, metodo: 'pin', dispositivo: 'Caja', sedeDispositivo: SEDE_1 };
    });
    for (const [metodo, ruta] of [
      ['post', ''],
      ['put', `/${uuid(900)}/plazo`],
      ['post', `/${uuid(900)}/liberacion`],
    ] as const) {
      const r = await pedir(metodo, ruta, {}).expect(403);
      expect(r.body).toMatchObject({ codigo: 'cuenta.requiere_contrasena' });
    }
    conPin.mockRestore();
  });
});
