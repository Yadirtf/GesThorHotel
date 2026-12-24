import type { INestApplication } from '@nestjs/common';
import { type Fecha, fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { ConsultarHoja } from '../../src/modulos/reservas/aplicacion/consultar-hoja';
import { FirmarLlegada } from '../../src/modulos/reservas/aplicacion/firmar-llegada';
import { VerFirma } from '../../src/modulos/reservas/aplicacion/ver-firma';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { firmasEnMemoria, TRAZO } from '../unitarias/reservas/firmas-en-memoria';
import { ANA, quien, uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** La firma de llegada por HTTP (#98), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const sede = firmasEnMemoria(new Date().toISOString());
const hoy: Fecha = fechaEn(new Date(), ZONA_HOTEL);
const id = sede.vender(101, hoy, sumarDias(hoy, 2), ANA);
const ruta = `/api/v1/reservas/${id}/llegada`;
const llegadaId = uuid(9001);
const conRol = (rol: 'recepcion' | 'camarera') =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const hoja = () => a.con(a.api.get(`${ruta}/hoja`), SEDE_1);
const firmar = (cuerpo: object) => a.con(a.api.put(`${ruta}/firma`), SEDE_1).send(cuerpo);
const ver = (cuerpo: object) => a.con(a.api.post(`${ruta}/firma/ver`), SEDE_1).send(cuerpo);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: ConsultarHoja, useValue: sede.firmas.consultar },
    { provide: FirmarLlegada, useValue: sede.firmas.firmar },
    { provide: VerFirma, useValue: sede.firmas.ver },
  ]);
  app = a.app;
  sede.marcas.clear();
  conRol('recepcion');
});
afterAll(() => app.close());

describe('la firma de llegada por HTTP', () => {
  it('se muestra la hoja, se firma y se ve, sin guardarse en el navegador', async () => {
    expect((await hoja().expect(409)).body).toMatchObject({ codigo: 'llegada.no_registrada' });
    sede.marcas.set(uuid(101), { estado: 'limpia', marcadaEn: new Date() });
    const llegada = { reservaId: id, llegadaId, huespedId: ANA, versionVista: 1, yaEstaba: false };
    expect((await sede.registrar.ejecutar(quien, llegada)).ok).toBe(true);
    const r = await hoja().expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const { porFirmar } = r.body as { porFirmar: { huella: string; hoja: object } };
    expect(porFirmar.hoja).toMatchObject({ huesped: 'Ana Pérez', habitacion: '101', llegada: hoy });
    const pedido = { llegadaId, huella: porFirmar.huella, firma: TRAZO };
    const { en } = (await firmar(pedido).expect(200)).body as { en: string };
    expect((await firmar(pedido).expect(200)).body).toEqual({ en });
    expect((await hoja().expect(200)).body).toMatchObject({
      ...{ porFirmar: null, impide: null },
      firmada: { en, seVe: true },
    });
    const vista = await ver({ llegadaId }).expect(200);
    expect(vista.headers['cache-control']).toBe('no-store');
    expect(vista.body).toEqual({ hoja: porFirmar.hoja, firma: TRAZO, en });
    const otra = { ...pedido, firma: { tipo: 'nombre', nombre: 'Ana Pérez' } };
    expect((await firmar(otra).expect(409)).body).toMatchObject({ codigo: 'firma.ya_registrada' });
    expect((await ver({ llegadaId: uuid(9002) }).expect(404)).body).toMatchObject({
      codigo: 'firma.no_encontrada',
    });
  });

  it('rechaza lo que no se entiende', async () => {
    const bien = { llegadaId, huella: '0'.repeat(64), firma: TRAZO };
    for (const mal of [
      { ...bien, llegadaId: 'x' },
      { ...bien, huella: 'x' },
      { ...bien, firma: { tipo: 'imagen', datos: 'x' } },
      { ...bien, firma: { ...TRAZO, tiempos: [1] } },
      { ...bien, firma: { tipo: 'trazo', trazos: [[1, 2.5]] } },
      { ...bien, firma: { tipo: 'trazo', trazos: [] } },
      { ...bien, firma: { tipo: 'nombre', nombre: 'a'.repeat(400) } },
    ])
      await firmar(mal).expect(400);
    await ver({}).expect(400);
  });

  it('una camarera no la pide ni la ve', async () => {
    conRol('camarera');
    await hoja().expect(403);
    await firmar({ llegadaId, huella: '0'.repeat(64), firma: TRAZO }).expect(403);
    await ver({ llegadaId }).expect(403);
    conRol('recepcion');
  });
});
