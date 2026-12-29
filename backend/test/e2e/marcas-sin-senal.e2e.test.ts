import { fechaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ZONA_HOTEL } from '../../src/compartido/dominio/zona-hotel';
import {
  REPOSITORIO_REPARTO,
  type RepositorioReparto,
} from '../../src/modulos/limpieza/aplicacion/puertos/reparto';
import type { HabitacionPorRepartir } from '../../src/modulos/limpieza/dominio/reparto';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { uuid } from '../unitarias/habitaciones/inventario-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Una marca que esperó en el celular, sobre HTTP (#104), con una sola habitación en memoria. */
const HOY = fechaEn(new Date(), ZONA_HOTEL);
const MIAS = '/api/v1/limpieza/mis-tareas';
const id = uuid(102);
let habitacion: HabitacionPorRepartir = {
  ...{ habitacionId: id, numero: '201', pisoId: null, estado: 'sucia' },
  ...{ marcadaEn: null, cambioId: null },
};
const sinUso = () => Promise.reject(new Error('No se usa aquí'));
const repositorio: RepositorioReparto = {
  leer: () =>
    Promise.resolve({
      ...{ pisos: [], habitaciones: [habitacion], ocupacion: new Map() },
      asignaciones: new Map([[id, MIEMBRO]]),
    }),
  cambiarTarea: (_contexto, _dia, _id, trabajo) =>
    trabajo(
      {
        marcar: (_ids, estado, cambioId = uuid(900)) => {
          habitacion = { ...habitacion, estado, cambioId };
          return Promise.resolve();
        },
        registrar: () => Promise.resolve(),
      },
      { ...habitacion, miembroId: MIEMBRO },
    ),
  cambiar: sinUso,
};

let a: Awaited<ReturnType<typeof armarAutorizacion>>;
beforeAll(async () => {
  a = await armarAutorizacion([], () => [{ provide: REPOSITORIO_REPARTO, useValue: repositorio }]);
  const sedes = [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'camarera' as const }];
  a.darAccesos({ miembroId: MIEMBRO, esDueno: false, sedes });
});
afterAll(() => a.app.close());

it('vale una vez, solo hoy y sobre lo que se vio', async () => {
  const enviar = (cuerpo: object) => a.con(a.api.put(`${MIAS}/${id}/estado`), SEDE_1).send(cuerpo);
  const marca = { estado: 'limpia', operacionId: uuid(1), sobre: null, fecha: HOY };
  const ayer = await enviar({ ...marca, fecha: sumarDias(HOY, -1) }).expect(409);
  expect(ayer.body).toMatchObject({ codigo: 'limpieza.tarea_de_otro_dia' });
  await enviar(marca).expect(204);
  await enviar(marca).expect(204);
  const r = await a.con(a.api.get(MIAS), SEDE_1).expect(200);
  expect(r.body).toMatchObject({ tareas: [{ estado: 'limpia', cambioId: uuid(1) }] });
  const vieja = await enviar({ ...marca, estado: 'sucia', operacionId: uuid(2) }).expect(409);
  expect(vieja.body).toMatchObject({ codigo: 'limpieza.estado_cambio' });
  const mezclada = { ...marca, estadoVisto: 'sucia' };
  const sinVer = { estado: 'limpia', operacionId: uuid(3), fecha: HOY };
  for (const cuerpo of [mezclada, sinVer, { ...marca, sobre: 'x' }]) {
    await enviar(cuerpo).expect(400);
  }
});
