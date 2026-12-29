import { exito } from '@gesthor/dominio';

import { error, type Manejadores } from './app-falsa';
import { ANA } from './datos-equipo';
import { hotelVivo, idDe, PISO_2, TODO } from './datos-limpieza';

// Datos de ejemplo de los flujos del reparto de la limpieza (solo pruebas).
export const REPARTO = 'GET /api/v1/limpieza/reparto';
export const GUARDAR = 'PUT /api/v1/limpieza/reparto';
export const MIAS = 'GET /api/v1/limpieza/mis-tareas';
export const MARCAR = 'PUT /api/v1/limpieza/mis-tareas/{habitacionId}/estado';
export const BEA = '40000000-0000-4000-8000-00000000000b';
export const REPARTE = [...TODO, 'limpieza.asignar'];

const PISO_1 = PISO_2.replace(/2$/, '1');
const PISOS = [
  { pisoId: PISO_1, nombre: 'Piso 1' },
  { pisoId: PISO_2, nombre: 'Piso 2' },
];
const PERSONAS = [
  { miembroId: ANA, nombre: 'Ana Ruiz', camarera: true },
  { miembroId: BEA, nombre: 'Bea Gil', camarera: true },
];

interface Cambio {
  readonly habitacionId: string;
  readonly miembroId: string | null;
  readonly visto: string | null;
}

/** El hotel de limpieza con su reparto, que se recuerda; `duenas` deja simular lo que hace otra persona. */
export function hotelConReparto(extra: Manejadores = {}, permisos: readonly string[] = REPARTE) {
  const duenas: Record<string, string | null> = {};
  const situacion: Readonly<Record<string, string>> = { '102': 'sale', '201': 'sigue' };
  /** Las de quien ya hizo el check-out (#102). */
  const salieron = new Set<string>();
  /** El cambio que dejó así cada una (#104): distinto si alguien la usó después. */
  const cambios: Record<string, string | null> = {};
  const { estados, manejadores } = hotelVivo({}, permisos);
  const tarea = (numero: string) => ({
    habitacionId: idDe(numero),
    numero,
    pisoId: numero.startsWith('1') ? PISO_1 : PISO_2,
    estado: estados[numero],
    situacion: situacion[numero] ?? null,
    yaSalio: salieron.has(numero),
  });
  const propios: Manejadores = {
    [REPARTO]: () =>
      exito({
        fecha: '2026-12-23',
        pisos: PISOS,
        personas: PERSONAS,
        habitaciones: Object.keys(estados).map((numero) => ({
          ...tarea(numero),
          asignadaA: duenas[numero] ?? null,
        })),
      }),
    [GUARDAR]: (cuerpo) => {
      const { cambios } = cuerpo as { cambios: readonly Cambio[] };
      for (const { habitacionId, miembroId, visto } of cambios) {
        const numero = habitacionId.slice(-3);
        if ((duenas[numero] ?? null) !== visto) return error(409, 'limpieza.reparto_cambio');
        duenas[numero] = miembroId;
      }
      return exito(undefined);
    },
    [MIAS]: () =>
      exito({
        fecha: '2026-12-23',
        pisos: PISOS,
        tareas: Object.keys(estados)
          .filter((numero) => duenas[numero] === ANA)
          .map((numero) => ({ ...tarea(numero), cambioId: cambios[numero] ?? null })),
      }),
    [MARCAR]: (cuerpo, parametros) => {
      const { estado, operacionId, sobre } = cuerpo as Record<string, string | null>;
      const numero = (parametros?.habitacionId ?? '').slice(-3);
      if (duenas[numero] !== ANA) return error(404, 'limpieza.tarea_no_encontrada');
      if (estados[numero] === estado) return exito(undefined);
      if ((cambios[numero] ?? null) !== sobre) return error(409, 'limpieza.estado_cambio');
      estados[numero] = estado ?? '';
      cambios[numero] = operacionId ?? null;
      return exito(undefined);
    },
  };
  return {
    estados,
    duenas,
    salieron,
    cambios,
    manejadores: { ...manejadores, ...propios, ...extra },
  };
}
