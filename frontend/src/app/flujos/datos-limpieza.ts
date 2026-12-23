import { exito } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores } from './app-falsa';
import { ANA, SEDE_A } from './datos-equipo';

// Datos de ejemplo de los flujos de limpieza (solo pruebas).
export const TABLERO = 'GET /api/v1/habitaciones/estados';
export const CAMBIAR = 'PUT /api/v1/habitaciones/{habitacionId}/estado';
const PISO = (n: number) => `10000000-0000-4000-8000-00000000000${n}`;
export const PISO_2 = PISO(2);
export const idDe = (numero: string) => `30000000-0000-4000-8000-000000000${numero}`;

export const TODO = ['estados.gestionar', 'estados.limpiar', 'estados.inspeccionar'];
const accesoCon = (permisos: readonly string[]) => ({
  miembroId: ANA,
  esDueno: false,
  sedes: [{ sedeId: SEDE_A, nombre: 'Centro', rol: 'ama-de-llaves', permisos }],
});

const INICIAL: Readonly<Record<string, string>> = {
  '101': 'sucia',
  '102': 'limpia',
  '201': 'inspeccionada',
  '204': 'sucia',
  '205': 'fuera-de-servicio',
};

/** Un hotel que recuerda lo que se marca, como la API; `estados` deja simular lo que hace otra persona. */
export function hotelVivo(extra: Manejadores = {}, permisos: readonly string[] = TODO) {
  const estados: Record<string, string> = { ...INICIAL };
  const numeroDe = (id: string | undefined) => (id ?? '').slice(-3);
  const manejadores: Manejadores = {
    ...CON_SESION,
    'GET /api/v1/mi-acceso': () => exito(accesoCon(permisos)),
    [TABLERO]: () =>
      exito({
        pisos: [1, 2].map((n) => ({ pisoId: PISO(n), nombre: `Piso ${n}` })),
        habitaciones: Object.entries(estados).map(([numero, estado]) => ({
          habitacionId: idDe(numero),
          numero,
          pisoId: PISO(Number(numero[0])),
          estado,
        })),
      }),
    [CAMBIAR]: (cuerpo, parametros) => {
      const { estado, estadoVisto } = cuerpo as { estado: string; estadoVisto: string };
      const numero = numeroDe(parametros?.habitacionId);
      if (!(numero in estados)) return error(404, 'habitacion.no_encontrada');
      if (estados[numero] !== estado && estados[numero] !== estadoVisto) {
        return error(409, 'habitacion.estado_cambio');
      }
      estados[numero] = estado;
      return exito(undefined);
    },
    ...extra,
  };
  return { estados, manejadores };
}
