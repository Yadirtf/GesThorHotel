import type { INestApplication } from '@nestjs/common';
import { Dinero, fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { ConsultarDisponibilidad } from '../../src/modulos/reservas/aplicacion/consultar-disponibilidad';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { sedeEnMemoria, TIPOS, uuid } from '../unitarias/reservas/reservas-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** GET /disponibilidad sobre HTTP (#73), con la sede en memoria. */
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const hoy = fechaEn(new Date(), ZONA_HOTEL);
const [entrada, salida] = [sumarDias(hoy, 10), sumarDias(hoy, 12)];
const RUTA = '/api/v1/disponibilidad';
type Rol = 'administrador' | 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador';
const conRol = (rol: Rol) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const pedir = (consulta: string) => a.con(a.api.get(`${RUTA}?personas=2&${consulta}`), SEDE_1);

const sede = sedeEnMemoria(TIPOS.slice(0, 1), new Date().toISOString());

beforeAll(async () => {
  const { cotizar } = sede;
  a = await armarAutorizacion([], () => [{ provide: ConsultarDisponibilidad, useValue: cotizar }]);
  app = a.app;
});
afterAll(() => app.close());

describe('disponibilidad por HTTP', () => {
  it('administrador y recepción la ven; los demás roles y quien no entró, no', async () => {
    for (const rol of ['administrador', 'recepcion'] as const) {
      conRol(rol);
      const r = await pedir(`entrada=${entrada}&salida=${salida}`).expect(200);
      expect(r.body).toEqual({
        hoy,
        entrada,
        salida,
        estanciaMinima: null,
        tipos: [
          {
            tipoId: uuid(1),
            nombre: 'Doble',
            capacidad: 2,
            libres: 2,
            problema: null,
            total: '360000.00',
            tramos: [{ desde: entrada, noches: 2, precio: '180000.00' }],
            planes: [],
          },
        ],
        planes: [],
        otrasFechas: [],
      });
      expect(r.headers['cache-control']).toContain('no-store');
    }
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await pedir(`entrada=${entrada}&salida=${salida}`).expect(403);
    }
    await a.api.get(`${RUTA}?entrada=${entrada}&salida=${salida}`).expect(401);
  });

  it('trae el total con cada plan y, si hoy no queda, otras fechas', async () => {
    conRol('recepcion');
    const plan = { planId: uuid(50), nombre: 'Con desayuno', descuento: null };
    const suplemento = Dinero.dePesos(20_000n);
    sede.tarifas.planes.push({ ...plan, suplemento, noReembolsable: false, convenio: false });
    const conPlan = await pedir(`entrada=${entrada}&salida=${salida}`).expect(200);
    expect(conPlan.body).toMatchObject({
      planes: [{ ...plan, suplemento: '20000.00' }],
      tipos: [{ planes: [{ planId: plan.planId, total: '440000.00' }] }],
    });
    sede.tarifas.planes.length = 0;
    sede.cerradas.push(...(TIPOS[0]?.habitaciones ?? []));
    const sinHoy = await pedir('').expect(200);
    const manana = { entrada: sumarDias(hoy, 1), salida: sumarDias(hoy, 2) };
    expect(sinHoy.body).toMatchObject({ tipos: [{ libres: 0 }] });
    expect((sinHoy.body as { otrasFechas: unknown[] }).otrasFechas).toContainEqual(manana);
    sede.cerradas.length = 0;
  });

  it('marca la fecha que falla', async () => {
    conRol('recepcion');
    const texto = expect.any(String) as string;
    const casos = [
      [salida, entrada, 'disponibilidad.fechas_invalidas', { entrada: texto, salida: texto }],
      [sumarDias(hoy, -3), entrada, 'disponibilidad.entrada_pasada', { entrada: texto }],
      [sumarDias(hoy, 800), sumarDias(hoy, 801), 'disponibilidad.muy_lejana', { entrada: texto }],
    ] as const;
    for (const [desde, hasta, codigo, campos] of casos) {
      const r = await pedir(`entrada=${desde}&salida=${hasta}`).expect(400);
      expect(r.body).toMatchObject({ codigo, campos });
    }
  });

  it('parámetros que faltan, sobran, se repiten o son raros: 400', async () => {
    conRol('recepcion');
    const buena = `entrada=${entrada}&salida=${salida}`;
    for (const mala of [
      `${buena}&personas=3`,
      `entrada=&salida=${salida}`,
      'entrada=&salida=',
      `entrada=${entrada}`,
      `${buena}&sedeId=${uuid(5)}`,
      `${buena}&entrada=${entrada}`,
      `entrada[a]=1&salida=${salida}`,
      `entrada=${'9'.repeat(500)}&salida=${salida}`,
    ]) {
      const r = await pedir(mala).expect(400);
      expect(JSON.stringify(r.body)).not.toContain('99999');
    }
  });

  it('las personas son obligatorias, de 1 a 20 y en dígitos; sin fechas cotiza esta noche', async () => {
    conRol('recepcion');
    for (const mala of [
      '',
      'personas=',
      'personas=0',
      'personas=21',
      'personas=2.5',
      'personas=1e1',
    ]) {
      const r = await a.con(a.api.get(`${RUTA}?${mala}`), SEDE_1).expect(400);
      expect(r.body).toHaveProperty('campos.personas');
    }
    const r = await pedir('').expect(200);
    expect(r.body).toMatchObject({ entrada: hoy, salida: sumarDias(hoy, 1) });
  });

  it('desde aquí no hay forma de ocupar una habitación desde fuera', async () => {
    conRol('administrador');
    for (const metodo of ['post', 'put', 'patch', 'delete'] as const) {
      await a.con(a.api[metodo](RUTA), SEDE_1).send({}).expect(404);
    }
  });

  it('con la empresa trae también su tarifa de convenio', async () => {
    conRol('recepcion');
    const corporativa = { planId: uuid(51), nombre: 'Corporativa', suplemento: null };
    sede.tarifas.planes.push({
      ...corporativa,
      ...{ descuento: 10, noReembolsable: false, convenio: true },
    });
    sede.convenios.set(uuid(401), corporativa.planId);
    const fechas = `entrada=${entrada}&salida=${salida}`;
    expect((await pedir(fechas).expect(200)).body).toMatchObject({ planes: [] });
    const suya = await pedir(`${fechas}&companiaId=${uuid(401)}`).expect(200);
    expect(suya.body).toMatchObject({ planes: [{ ...corporativa, convenio: true }] });
    await pedir(`${fechas}&companiaId=no-es-uuid`).expect(400);
    sede.tarifas.planes.length = 0;
  });
});
