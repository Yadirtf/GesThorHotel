import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type { RepositorioEstados } from '../../../src/modulos/habitaciones/aplicacion/puertos/estados-del-dia';
import type { EstadoDelDia } from '../../../src/modulos/habitaciones/dominio/estado-del-dia';
import type { Habitacion, Piso } from '../../../src/modulos/habitaciones/dominio/inventario';

/** El tablero de una sede en memoria (#81). */
export function estadosEnMemoria(habitaciones: Habitacion[], pisos: Piso[] = []) {
  const estados = new Map<string, EstadoDelDia>();
  /** Cuándo se marcó; sin nada, no se sabe. */
  const horas = new Map<string, Date>();
  const eventos: EventoDominio[] = [];
  const repositorio: RepositorioEstados = {
    leer: () =>
      Promise.resolve({
        pisos,
        habitaciones: habitaciones
          .filter((h) => h.estado === 'activa')
          .map(({ habitacionId, numero, pisoId }) => ({ habitacionId, numero, pisoId })),
        estados: [...estados].map(([habitacionId, estado]) => ({ habitacionId, estado })),
      }),
    cambiar: (_, id, trabajo) => {
      const h = habitaciones.find((x) => x.habitacionId === id);
      return trabajo(
        {
          guardar: (estado) => Promise.resolve(void estados.set(id, estado)),
          registrar: (evento) => Promise.resolve(void eventos.push(evento)),
        },
        h
          ? {
              ...{ numero: h.numero, inventario: h.estado },
              ...{ estado: estados.get(id) ?? null, marcadaEn: horas.get(id) ?? null },
            }
          : null,
      );
    },
  };
  return { repositorio, estados, horas, eventos };
}
