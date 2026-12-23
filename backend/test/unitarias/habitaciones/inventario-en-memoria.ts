import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type {
  CambiosInventario,
  RepositorioInventario,
} from '../../../src/modulos/habitaciones/aplicacion/puertos/inventario';
import type {
  Habitacion,
  Inventario,
  Piso,
  TipoHabitacion,
} from '../../../src/modulos/habitaciones/dominio/inventario';

/** Id de prueba legible: uuid(1), uuid(2)… */
export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const tipo = (n: number, cambios: Partial<TipoHabitacion> = {}): TipoHabitacion => ({
  tipoId: uuid(n),
  nombre: `Tipo ${n}`,
  capacidad: 2,
  camas: { doble: 1 },
  amenidades: ['televisor'],
  ...cambios,
});
export const piso = (n: number, nombre = `Piso ${n}`): Piso => ({ pisoId: uuid(n), nombre });
export const habitacion = (n: number, cambios: Partial<Habitacion> = {}): Habitacion => ({
  habitacionId: uuid(n),
  numero: String(n),
  tipoId: uuid(1),
  pisoId: null,
  estado: 'activa',
  ...cambios,
});

/** Una sede en memoria: guarda lo que escriben los casos de uso y los eventos que registran. */
export function inventarioEnMemoria(inicial: Partial<Inventario> = {}) {
  let actual: Inventario = { pisos: [], tipos: [], habitaciones: [], ...inicial };
  const eventos: EventoDominio[] = [];
  /** Las que volvieron a estar sucias al reactivarlas (#81). */
  const olvidadas: string[] = [];
  const poner = (cambios: Partial<Inventario>): Promise<void> => {
    actual = { ...actual, ...cambios };
    return Promise.resolve();
  };
  const cambios: CambiosInventario = {
    crearPisos: (p) => poner({ pisos: [...actual.pisos, ...p] }),
    renombrarPiso: (p) =>
      poner({ pisos: actual.pisos.map((x) => (x.pisoId === p.pisoId ? p : x)) }),
    eliminarPiso: (id) => poner({ pisos: actual.pisos.filter((x) => x.pisoId !== id) }),
    crearTipo: (t) => poner({ tipos: [...actual.tipos, t] }),
    actualizarTipo: (t) =>
      poner({ tipos: actual.tipos.map((x) => (x.tipoId === t.tipoId ? t : x)) }),
    eliminarTipo: (id) => poner({ tipos: actual.tipos.filter((x) => x.tipoId !== id) }),
    crearHabitaciones: (h) => poner({ habitaciones: [...actual.habitaciones, ...h] }),
    actualizarHabitacion: (h) =>
      poner({
        habitaciones: actual.habitaciones.map((x) =>
          x.habitacionId === h.habitacionId ? { ...h, estado: x.estado } : x,
        ),
      }),
    cambiarEstado: (id, estado) =>
      poner({
        habitaciones: actual.habitaciones.map((x) =>
          x.habitacionId === id ? { ...x, estado } : x,
        ),
      }),
    olvidarLimpieza: (id) => {
      olvidadas.push(id);
      return Promise.resolve();
    },
    eliminarHabitacion: (id) =>
      poner({ habitaciones: actual.habitaciones.filter((x) => x.habitacionId !== id) }),
    registrar: (evento) => {
      eventos.push(evento);
      return Promise.resolve();
    },
  };
  const repositorio: RepositorioInventario = {
    leer: () => Promise.resolve(actual),
    cambiar: (_contexto, trabajo) => trabajo(cambios, actual),
  };
  return {
    repositorio,
    eventos,
    olvidadas,
    tipos: () => eventos.map((e) => e.tipo),
    actual: () => actual,
  };
}
