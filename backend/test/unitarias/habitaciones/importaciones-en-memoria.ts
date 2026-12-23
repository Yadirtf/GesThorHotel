import type { ContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';
import type {
  CambiosImportacion,
  RepositorioImportaciones,
} from '../../../src/modulos/habitaciones/aplicacion/puertos/importaciones';
import type { ErrorInventario } from '../../../src/modulos/habitaciones/dominio/errores-inventario';
import type {
  FilaImportada,
  Importacion,
} from '../../../src/modulos/habitaciones/dominio/importacion';
import type { inventarioEnMemoria } from './inventario-en-memoria';

type Guardada = Importacion & { filas: readonly FilaImportada[] };

/** Las cargas de una sede en memoria (#78), sobre el mismo inventario que los demás casos de uso. */
export function importacionesEnMemoria(inventario: ReturnType<typeof inventarioEnMemoria>) {
  const guardadas = new Map<string, Guardada>();
  const ultima = () => [...guardadas.values()].at(-1) ?? null;
  const cambiosCon = (c: Omit<CambiosImportacion, keyof typeof propios>): CambiosImportacion => ({
    crearPisos: (p) => c.crearPisos(p),
    crearHabitaciones: (h) => c.crearHabitaciones(h),
    registrar: (e) => c.registrar(e),
    ...propios,
  });
  const propios = {
    buscar: (id, filas) => {
      const importacion = guardadas.get(id);
      const mismasFilas = JSON.stringify(importacion?.filas) === JSON.stringify(filas);
      return Promise.resolve(importacion ? { importacion, mismasFilas } : null);
    },
    pendiente: () =>
      Promise.resolve([...guardadas.values()].find((i) => i.estado === 'pendiente') ?? null),
    guardar: ({ importacionId, creadaEn }, filas) => {
      guardadas.set(importacionId, {
        importacionId,
        creadaEn,
        filas,
        cuantas: filas.length,
        estado: 'pendiente',
        creadas: null,
        fallos: [],
      });
      return Promise.resolve();
    },
    porProcesar: (id) => {
      const carga = guardadas.get(id);
      return Promise.resolve(carga?.estado === 'pendiente' ? carga : null);
    },
    terminar: (id, resultado) => {
      const carga = guardadas.get(id);
      if (carga?.estado !== 'pendiente') throw new Error('La carga ya no estaba pendiente');
      const estado = 'creadas' in resultado ? ('lista' as const) : ('fallida' as const);
      guardadas.set(id, { ...carga, estado, ...resultado });
      return Promise.resolve();
    },
    retirarViejas: (antesDe) => {
      for (const [id, i] of guardadas) {
        if (i.estado !== 'pendiente' && i.creadaEn < antesDe) guardadas.delete(id);
      }
      return Promise.resolve();
    },
  } satisfies Partial<CambiosImportacion>;

  const repositorio: RepositorioImportaciones = {
    leer: (_contexto, id) => Promise.resolve(guardadas.get(id) ?? null),
    ultima: (_contexto, desde) => {
      const i = ultima();
      return Promise.resolve(i && i.creadaEn >= desde ? i : null);
    },
    cambiar: (contexto: ContextoEmpresa, trabajo) =>
      inventario.repositorio.cambiar(
        contexto,
        (c, actual) => trabajo(cambiosCon(c), actual) as Promise<never>,
      ) as Promise<{ ok: false; error: ErrorInventario }> as Promise<never>,
  };
  return { repositorio, guardadas };
}
