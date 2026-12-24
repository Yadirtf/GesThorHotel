import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  type ConsultaHechos,
  REGISTRO_ACTIVIDAD,
} from '../../src/modulos/auditoria/aplicacion/puertos/registro-actividad';
import type { Hecho } from '../../src/modulos/auditoria/dominio/movimiento';
import { NOMBRES_COMPANIAS } from '../../src/modulos/companias';
import { DIRECTORIO_EMPRESA } from '../../src/modulos/empresas';
import { NOMBRES_INVENTARIO } from '../../src/modulos/habitaciones';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { armarAutorizacion, MIEMBRO, ROSA } from './apoyo-autorizacion';

/** El registro de actividad sobre HTTP (#67), con los hechos en memoria. */
const RUTA = '/api/v1/auditoria';
const CUENTA_ROSA = 'cccccccc-0000-4000-8000-0000000000bb';
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
let hechos: Hecho[] = [];
const consultas: ConsultaHechos[] = [];

const hecho = (n: number, cambios: Partial<Hecho> = {}): Hecho => ({
  id: `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`,
  ocurridoEn: new Date(Date.UTC(2026, 11, 22, 12, 0, 0, 999 - n)),
  tipo: 'habitaciones.desactivada',
  carga: { habitacionId: 'h', numero: '204', secreto: 'no sale' },
  usuarioId: CUENTA_ROSA,
  sedeId: SEDE_1,
  dispositivo: 'celular',
  ...cambios,
});
const pedir = (filtros: Record<string, string> = {}) =>
  a.con(a.api.get(RUTA), SEDE_1).query({ desde: '2026-12-22', hasta: '2026-12-22', ...filtros });
const comoDueno = () =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: true,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'dueno' }],
  });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    {
      provide: REGISTRO_ACTIVIDAD,
      useValue: {
        leer: (_: unknown, consulta: ConsultaHechos) => {
          consultas.push(consulta);
          return Promise.resolve(hechos.slice(0, consulta.cuantos));
        },
      },
    },
    {
      provide: DIRECTORIO_EMPRESA,
      useValue: {
        leer: () =>
          Promise.resolve({
            personas: [{ miembroId: ROSA, cuentaId: CUENTA_ROSA, nombre: 'Rosa Díaz' }],
            sedes: new Map([[SEDE_1, 'Centro']]),
            invitaciones: new Map(),
          }),
      },
    },
    { provide: NOMBRES_COMPANIAS, useValue: { leer: () => Promise.resolve(new Map()) } },
    { provide: NOMBRES_INVENTARIO, useValue: { leer: () => Promise.resolve(new Map()) } },
  ]);
  app = a.app;
});
beforeEach(() => {
  comoDueno();
  hechos = [];
  consultas.length = 0;
});
afterAll(() => app.close());

describe('actividad por HTTP', () => {
  it('solo la ve el dueño', async () => {
    for (const rol of ['administrador', 'recepcion', 'contador'] as const) {
      a.darAccesos({
        miembroId: MIEMBRO,
        esDueno: false,
        sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
      });
      await pedir().expect(403);
    }
    await a.api.get(RUTA).expect(401);
    expect(consultas).toEqual([]);
  });

  it('dice quién, qué, cuándo y desde dónde, sin la carga ni la cuenta', async () => {
    hechos = [
      hecho(1),
      hecho(2, { usuarioId: '00000000-0000-0000-0000-000000000000', tipo: 'viejo.tipo' }),
    ];
    const r = await pedir().expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toEqual({
      movimientos: [
        {
          id: hecho(1).id,
          ocurridoEn: hecho(1).ocurridoEn.toISOString(),
          tipo: 'habitaciones.desactivada',
          autor: { miembroId: ROSA, nombre: 'Rosa Díaz' },
          sede: 'Centro',
          dispositivo: 'celular',
          detalle: {
            referencia: '204',
            variante: null,
            huespedId: null,
            roles: [],
            campos: [],
            cambios: [],
          },
        },
        expect.objectContaining({ tipo: 'otro', autor: null }),
      ],
      siguiente: null,
    });
    expect(r.text).not.toMatch(/no sale|cccccccc/);
  });

  it('de 50 en 50: el cursor sigue justo después del último', async () => {
    hechos = Array.from({ length: 51 }, (_, i) => hecho(i));
    const r = await pedir().expect(200);
    const cuerpo = r.body as { movimientos: unknown[]; siguiente: string };
    expect(cuerpo.movimientos).toHaveLength(50);
    await pedir({ cursor: cuerpo.siguiente }).expect(200);
    expect(consultas[1]?.despuesDe).toEqual({
      ocurridoEn: hecho(49).ocurridoEn,
      id: hecho(49).id,
    });
  });

  it('filtra por persona y grupo; alguien que no es del equipo no hizo nada', async () => {
    await pedir({ miembroId: ROSA, grupo: 'precios' }).expect(200);
    expect(consultas[0]?.usuarioId).toBe(CUENTA_ROSA);
    expect(consultas[0]?.tipos).toContain('tarifas.base-cambiada');
    expect(consultas[0]?.tipos).not.toContain('empresas.sede-creada');
    const ajeno = await pedir({ miembroId: MIEMBRO }).expect(200);
    expect(ajeno.body).toEqual({ movimientos: [], siguiente: null });
    expect(consultas).toHaveLength(1);
  });

  it('rechaza filtros inválidos', async () => {
    const malos: Record<string, string>[] = [
      { hasta: '2026-12-21' },
      { desde: '2026-01-01' },
      { grupo: 'todo' },
      { miembroId: '1' },
      { cursor: 'x' },
      { usuarioId: ROSA },
    ];
    for (const malo of malos) await pedir(malo).expect(400);
    expect(consultas).toEqual([]);
  });

  it('no se puede escribir por ningún método', async () => {
    for (const metodo of ['post', 'put', 'patch', 'delete'] as const) {
      await a.con(a.api[metodo](RUTA), SEDE_1).expect(404);
    }
  });
});
