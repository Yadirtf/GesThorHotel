import type { INestApplication } from '@nestjs/common';
import { fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { HabitacionesParaHoy } from '../../src/modulos/reservas/aplicacion/habitaciones-para-hoy';
import { RecibirSinReserva } from '../../src/modulos/reservas/aplicacion/recibir-sin-reserva';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { llegadasEnMemoria } from '../unitarias/reservas/llegadas-en-memoria';
import { ANA, uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Llegar sin reserva por HTTP (#103), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const sede = llegadasEnMemoria(new Date().toISOString());
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const noches = { entrada: hoy, salida: sumarDias(hoy, 2) };
const RUTA = '/api/v1/reservas/con-llegada';
const conRol = (rol: 'recepcion' | 'camarera') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const llego = (cuerpo: object) => a.con(a.api.post(RUTA), SEDE_1).send(cuerpo);
const buscar = (consulta: object) => a.con(a.api.get(RUTA), SEDE_1).query(consulta);
const pedido = {
  ...{ reservaId: uuid(8001), llegadaId: uuid(9001), habitacionId: uuid(101), tipoId: uuid(1) },
  ...{ ...noches, personas: 2, huespedId: ANA, totalVisto: '360000.00' },
};

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: HabitacionesParaHoy, useValue: sede.paraHoy },
    { provide: RecibirSinReserva, useValue: sede.recibir },
  ]);
  app = a.app;
  sede.marcas.set(uuid(101), { estado: 'limpia', marcadaEn: new Date() });
  conRol('recepcion');
});
afterAll(() => app.close());

describe('sin reserva por HTTP', () => {
  it('se busca la habitación, se vende y se entrega', async () => {
    const body: unknown = (await buscar({ ...noches, personas: '2' }).expect(200)).body;
    expect((body as { habitaciones: object[] }).habitaciones[0]).toEqual({
      ...{
        habitacionId: uuid(101),
        numero: '101',
        tipoId: uuid(1),
        estado: 'limpia',
        lista: true,
        porSalir: false,
      },
    });
    const creada = await llego(pedido).expect(201);
    expect(creada.body).toMatchObject({ numero: 1001, llegada: { llegadaId: uuid(9001) } });
    await llego(pedido).expect(201);
    const otra = { ...pedido, reservaId: uuid(8002), llegadaId: uuid(9002) };
    expect((await llego(otra).expect(409)).body).toMatchObject({
      codigo: 'reserva.habitacion_ocupada',
    });
  });

  it('rechaza lo que no se entiende', async () => {
    for (const mal of [
      { llegadaId: 'x' },
      { llegadaId: undefined },
      { habitacionId: null },
      { habitacionId: undefined },
      { huespedId: undefined },
      { yaEstaba: true },
      { entrada: sumarDias(hoy, 1) },
    ])
      await llego({ ...pedido, reservaId: uuid(8003), ...mal }).expect(400);
    await buscar({ ...noches, personas: 'dos' }).expect(400);
    await buscar({ personas: '2' }).expect(400);
  });

  it('una camarera no recibe huéspedes', async () => {
    conRol('camarera');
    await buscar({ ...noches, personas: '2' }).expect(403);
    await llego(pedido).expect(403);
    conRol('recepcion');
  });
});
