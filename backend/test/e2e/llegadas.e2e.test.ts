import type { INestApplication } from '@nestjs/common';
import { type Fecha, fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { DeshacerLlegada } from '../../src/modulos/reservas/aplicacion/deshacer-llegada';
import { PrepararLlegada } from '../../src/modulos/reservas/aplicacion/preparar-llegada';
import { RegistrarLlegada } from '../../src/modulos/reservas/aplicacion/registrar-llegada';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { llegadasEnMemoria } from '../unitarias/reservas/llegadas-en-memoria';
import { ANA, uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** El check-in por HTTP (#98), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const sede = llegadasEnMemoria(new Date().toISOString());
const hoy: Fecha = fechaEn(new Date(), ZONA_HOTEL);
const id = sede.vender(101, hoy, sumarDias(hoy, 2), ANA);
const ruta = `/api/v1/reservas/${id}/llegada`;
const conRol = (rol: 'recepcion' | 'camarera') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const llegadaId = uuid(9001);
const ver = () => a.con(a.api.get(ruta), SEDE_1);
const llego = (cuerpo: object) => a.con(a.api.put(ruta), SEDE_1).send(cuerpo);
const deshacer = (cuerpo: object) => a.con(a.api.post(`${ruta}/deshacer`), SEDE_1).send(cuerpo);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: PrepararLlegada, useValue: sede.preparar },
    { provide: RegistrarLlegada, useValue: sede.registrar },
    { provide: DeshacerLlegada, useValue: sede.deshacer },
  ]);
  app = a.app;
  sede.marcas.set(uuid(101), { estado: 'limpia', marcadaEn: new Date() });
  conRol('recepcion');
});
afterAll(() => app.close());

describe('check-in por HTTP', () => {
  it('se prepara, se registra y se deshace', async () => {
    expect((await ver().expect(200)).body).toMatchObject({
      ...{ version: 1, huespedId: ANA },
      ...{ habitacion: { numero: '101', lista: true }, reserva: { llegada: null } },
    });
    const pedido = { llegadaId, huespedId: ANA, versionVista: 1 };
    const body = (await llego(pedido).expect(200)).body as { llegada: object };
    expect(body).toMatchObject({ huesped: 'Ana Pérez', cancelable: [], llegada: { llegadaId } });
    expect(Object.keys(body.llegada)).toEqual(['llegadaId', 'registradaEn']);
    await llego(pedido).expect(200);
    const otra = await llego({ ...pedido, llegadaId: uuid(9002) }).expect(409);
    expect(otra.body).toMatchObject({ codigo: 'llegada.ya_registrada' });
    const motivo = 'reserva-equivocada';
    expect((await deshacer({ llegadaId, motivo }).expect(200)).body).toMatchObject({
      llegada: null,
    });
  });

  it('rechaza lo que no se entiende', async () => {
    const bien = { llegadaId, huespedId: null, versionVista: 1 };
    for (const mal of [
      { ...bien, llegadaId: 'x' },
      { ...bien, huespedId: undefined },
      { ...bien, versionVista: 0 },
      { ...bien, yaEstaba: 'si' },
      { ...bien, primeraNoche: hoy },
    ])
      await llego(mal).expect(400);
    await deshacer({ llegadaId, motivo: 'porque sí' }).expect(400);
  });

  it('una camarera no recibe huéspedes', async () => {
    conRol('camarera');
    await ver().expect(403);
    await llego({ llegadaId, huespedId: null, versionVista: 1 }).expect(403);
    await deshacer({ llegadaId, motivo: 'no-se-quedo' }).expect(403);
    conRol('recepcion');
  });
});
