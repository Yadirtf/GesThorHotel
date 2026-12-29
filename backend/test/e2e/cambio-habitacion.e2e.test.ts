import type { INestApplication } from '@nestjs/common';
import { type Fecha, fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { CambiarHabitacion } from '../../src/modulos/reservas/aplicacion/cambiar-habitacion';
import { PrepararCambioHabitacion } from '../../src/modulos/reservas/aplicacion/preparar-cambio-habitacion';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { cambioHabitacionEnMemoria } from '../unitarias/reservas/cambio-habitacion-en-memoria';
import { uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Cambiar de habitación con el huésped adentro, por HTTP y con la sede en memoria (#103). */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const sede = cambioHabitacionEnMemoria(new Date().toISOString());
const hoy: Fecha = fechaEn(new Date(), ZONA_HOTEL);
const id = sede.alojado(sumarDias(hoy, -1), sumarDias(hoy, 2));
const ruta = `/api/v1/reservas/${id}/habitacion`;
const conRol = (rol: 'recepcion' | 'camarera') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const ver = (de = ruta) => a.con(a.api.get(de), SEDE_1);
const cambiar = (cuerpo: object) => a.con(a.api.put(ruta), SEDE_1).send(cuerpo);
const pedido = { habitacionId: uuid(102), versionVista: 1, motivo: 'dano' };

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: PrepararCambioHabitacion, useValue: sede.prepararCambio },
    { provide: CambiarHabitacion, useValue: sede.cambiarHabitacion },
  ]);
  app = a.app;
  sede.marcas.set(uuid(102), { estado: 'limpia', marcadaEn: new Date() });
  conRol('recepcion');
});
afterAll(() => app.close());

describe('cambiar de habitación por HTTP', () => {
  it('rechaza lo que no se entiende y a quien no recibe huéspedes', async () => {
    for (const mal of [
      { ...pedido, habitacionId: '102' },
      { ...pedido, versionVista: 0 },
      { ...pedido, motivo: 'El huésped Luis ronca' },
      { ...pedido, desde: hoy },
    ])
      await cambiar(mal).expect(400);
    conRol('camarera');
    await ver().expect(403);
    await cambiar(pedido).expect(403);
    conRol('recepcion');
    await ver('/api/v1/reservas/x/habitacion').expect(404);
  });

  it('dice a cuáles puede pasar, pasa, y repetirlo no cambia nada', async () => {
    const body = (await ver().expect(200)).body as { libres: object[] };
    expect(body).toMatchObject({ version: 1, habitacion: { numero: '101' } });
    expect(body.libres).toContainEqual({
      ...{ habitacionId: uuid(102), numero: '102', tipoId: uuid(1) },
      ...{ estado: 'limpia', lista: true, porSalir: false },
    });
    expect(body).toMatchObject({ tipos: [{ tipoId: uuid(1), nombre: 'Doble' }, {}, {}] });
    await cambiar(pedido).expect(200);
    expect((await cambiar(pedido).expect(200)).body).toMatchObject({ reservaId: id });
    const otra = await cambiar({ ...pedido, habitacionId: uuid(201) }).expect(409);
    expect(otra.body).toMatchObject({ codigo: 'reserva.cambio_entretanto' });
  });
});
