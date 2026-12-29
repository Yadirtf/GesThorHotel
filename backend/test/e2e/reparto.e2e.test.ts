import { fechaEn, sumarDias } from '@gesthor/dominio';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import { PERSONAL_DE_LIMPIEZA } from '../../src/modulos/limpieza/aplicacion/puertos/personal';
import {
  type CambiosTarea,
  REPOSITORIO_REPARTO,
  type RepositorioReparto,
} from '../../src/modulos/limpieza/aplicacion/puertos/reparto';
import type { HabitacionPorRepartir } from '../../src/modulos/limpieza/dominio/reparto';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { uuid } from '../unitarias/habitaciones/inventario-en-memoria';
import { armarAutorizacion, MIEMBRO, ROSA } from './apoyo-autorizacion';

/** El reparto sobre HTTP (#89), con el día en memoria. */
const HOY = fechaEn(new Date(), ZONA_HOTEL);
const [REPARTO, MIAS] = ['/api/v1/limpieza/reparto', '/api/v1/limpieza/mis-tareas'];
const SIN_MARCAR = { marcadaEn: null, cambioId: null };
const [H1, H2] = [uuid(101), uuid(102)];
const pisos = [
  { pisoId: uuid(50), nombre: 'Piso 1' },
  { pisoId: uuid(51), nombre: 'Piso 2' },
];
let habitaciones: HabitacionPorRepartir[] = [];
let asignaciones = new Map<string, string | null>();
/** Si quien sale hoy de la 101 ya se fue. */
let yaSalio = false;
const dia = () => ({
  habitaciones,
  asignaciones,
  ocupacion: new Map([[H1, { situacion: 'sale' as const, yaSalio }]]),
});
const cambios: CambiosTarea = {
  marcar: (ids, estado) => {
    habitaciones = habitaciones.map((h) => (ids.includes(h.habitacionId) ? { ...h, estado } : h));
    return Promise.resolve();
  },
  registrar: () => Promise.resolve(),
};
const repositorio: RepositorioReparto = {
  leer: () => Promise.resolve({ pisos, ...dia() }),
  cambiarTarea: (_contexto, _dia, id, trabajo) => {
    const habitacion = habitaciones.find((h) => h.habitacionId === id);
    const miembroId = asignaciones.get(id) ?? null;
    return trabajo(cambios, habitacion ? { ...habitacion, miembroId } : null);
  },
  cambiar: (_contexto, _dia, ids, trabajo) =>
    trabajo(
      {
        ...cambios,
        asignar: (nuevas) => {
          for (const n of nuevas) asignaciones.set(n.habitacionId, n.miembroId);
          return Promise.resolve();
        },
      },
      { ...dia(), habitaciones: habitaciones.filter((h) => ids.includes(h.habitacionId)) },
    ),
};
const personas = [
  { miembroId: MIEMBRO, nombre: 'Luz', camarera: false },
  { miembroId: ROSA, nombre: 'Rosa', camarera: true },
];

let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const conRol = (rol: RolSede) => {
  const sedes = [{ sedeId: SEDE_1, nombre: 'Centro', rol }];
  a.darAccesos({ miembroId: MIEMBRO, esDueno: false, sedes });
};
const ver = (ruta: string) => a.con(a.api.get(ruta), SEDE_1);
const cambio = (habitacionId: string, miembroId: string | null, visto: string | null = null) => ({
  habitacionId,
  miembroId,
  visto,
});
const repartir = (cambios: object[], fecha: string = HOY) =>
  a.con(a.api.put(REPARTO), SEDE_1).send({ fecha, cambios });
const marcar = (id: string, estado: string, estadoVisto: string) =>
  a.con(a.api.put(`${MIAS}/${id}/estado`), SEDE_1).send({ estado, estadoVisto });

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_REPARTO, useValue: repositorio },
    { provide: PERSONAL_DE_LIMPIEZA, useValue: { asignables: () => Promise.resolve(personas) } },
  ]);
  app = a.app;
});
beforeEach(() => {
  yaSalio = false;
  asignaciones = new Map();
  habitaciones = [
    { ...SIN_MARCAR, habitacionId: H1, numero: '101', pisoId: uuid(50), estado: 'limpia' },
    { ...SIN_MARCAR, habitacionId: H2, numero: '201', pisoId: uuid(51), estado: 'sucia' },
  ];
  conRol('ama-de-llaves');
});
afterAll(() => app.close());

describe('reparto de la limpieza por HTTP', () => {
  it('trae lo justo para repartir, y al guardar se ve quién la tiene', async () => {
    const primera = await ver(REPARTO).expect(200);
    expect(primera.headers['cache-control']).toBe('private, no-cache');
    expect(primera.body).toEqual({
      fecha: HOY,
      pisos,
      personas,
      habitaciones: [
        {
          habitacionId: H1,
          numero: '101',
          pisoId: uuid(50),
          estado: 'limpia',
          situacion: 'sale',
          yaSalio: false,
          asignadaA: null,
        },
        {
          habitacionId: H2,
          numero: '201',
          pisoId: uuid(51),
          estado: 'sucia',
          situacion: null,
          yaSalio: false,
          asignadaA: null,
        },
      ],
    });
    await repartir([cambio(H1.toUpperCase(), ROSA), cambio(H2, MIEMBRO)]).expect(204);
    const segunda = await ver(REPARTO).expect(200);
    expect(segunda.body).toMatchObject({
      habitaciones: [
        { asignadaA: ROSA, estado: 'sucia' },
        { asignadaA: MIEMBRO, estado: 'sucia' },
      ],
    });
  });

  it('la que se limpió después de que se fueran no se ensucia al repartirla', async () => {
    yaSalio = true;
    await repartir([cambio(H1, ROSA)]).expect(204);
    const r = await ver(REPARTO).expect(200);
    expect(r.body).toMatchObject({ habitaciones: [{ estado: 'limpia', yaSalio: true }, {}] });
  });

  it('dice por qué no: otro día, choque, persona, habitación o cuerpo inválido', async () => {
    asignaciones.set(H1, ROSA);
    const casos: [object[], string, string][] = [
      [[cambio(H1, MIEMBRO, ROSA)], sumarDias(HOY, -1), 'limpieza.otro_dia'],
      [[cambio(H1, MIEMBRO)], HOY, 'limpieza.reparto_cambio'],
      [[cambio(H2, uuid(7))], HOY, 'limpieza.persona_no_disponible'],
      [[cambio(uuid(7), ROSA)], HOY, 'limpieza.habitacion_no_disponible'],
    ];
    for (const [cambios, fecha, codigo] of casos) {
      const r = await repartir(cambios, fecha).expect(409);
      expect(r.body).toMatchObject({ codigo });
    }
    const uno = cambio(H2, ROSA);
    const muchos = Array.from({ length: 501 }, (_, i) => cambio(uuid(1000 + i), ROSA));
    for (const cambios of [[], [uno, uno], [{ ...uno, estado: 'limpia' }], muchos]) {
      await repartir(cambios).expect(400);
    }
    await repartir([uno], 'hoy').expect(400);
  });

  it('una camarera solo ve y marca lo suyo: ni el reparto, ni el tablero, ni el calendario', async () => {
    asignaciones.set(H2, MIEMBRO).set(H1, ROSA);
    conRol('camarera');
    const r = await ver(MIAS).expect(200);
    expect(r.body).toEqual({
      fecha: HOY,
      pisos: [pisos[1]],
      tareas: [
        {
          habitacionId: H2,
          numero: '201',
          pisoId: uuid(51),
          estado: 'sucia',
          situacion: null,
          yaSalio: false,
          cambioId: null,
        },
      ],
    });
    await marcar(H2, 'limpia', 'sucia').expect(204);
    await marcar(H2, 'limpia', 'sucia').expect(204);
    for (const id of [H1, uuid(7), 'x']) {
      const ajena = await marcar(id, 'limpia', 'sucia').expect(404);
      expect(ajena.body).toMatchObject({ codigo: 'limpieza.tarea_no_encontrada' });
    }
    await marcar(H2, 'inspeccionada', 'limpia').expect(400);
    habitaciones = habitaciones.map((h) => ({ ...h, estado: 'inspeccionada' as const }));
    const tarde = await marcar(H2, 'sucia', 'limpia').expect(409);
    expect(tarde.body).toMatchObject({ codigo: 'limpieza.estado_cambio' });
    await repartir([cambio(H1, MIEMBRO, ROSA)]).expect(403);
    for (const ruta of [REPARTO, '/api/v1/habitaciones/estados', '/api/v1/reservas']) {
      await ver(ruta).expect(403);
    }
  });

  it('recepción, mantenimiento y contador no reparten ni tienen tareas', async () => {
    for (const rol of ['recepcion', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      await ver(REPARTO).expect(403);
      await ver(MIAS).expect(403);
      await repartir([cambio(H1, ROSA)]).expect(403);
    }
  });
});
