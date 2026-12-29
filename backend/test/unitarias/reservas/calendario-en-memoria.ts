import type { Fecha } from '@gesthor/dominio';
import { ConsultarCalendario } from '../../../src/modulos/reservas/aplicacion/consultar-calendario';
import type {
  ApartadaEnCalendario,
  DejadaEnCalendario,
  EstadiaEnCalendario,
  HabitacionDelCalendario,
} from '../../../src/modulos/reservas/aplicacion/puertos/calendario';
import type { Ventana } from '../../../src/modulos/reservas/dominio/ventana-calendario';
import { ANA, ANDINOS, RETIRADO, uuid } from './reservas-en-memoria';

export const habitacion = (
  n: number,
  estado: HabitacionDelCalendario['estado'] = 'limpia',
): HabitacionDelCalendario => ({
  habitacionId: uuid(n),
  numero: String(n),
  pisoId: null,
  tipoId: uuid(1),
  estado,
});

export const estadia = (
  n: number,
  habitacionId: number,
  entrada: string,
  salida: string,
  cambios: Partial<EstadiaEnCalendario> = {},
): EstadiaEnCalendario => ({
  habitacionId: uuid(habitacionId),
  reservaId: uuid(5000 + n),
  numero: n,
  version: 1,
  huespedId: ANA,
  alojado: false,
  habitacionDesde: null,
  yaSalio: false,
  grupo: null,
  personas: 2,
  tipoId: uuid(1),
  entrada: entrada as Fecha,
  salida: salida as Fecha,
  ...cambios,
});

/** El calendario de una sede en memoria, que recuerda qué días se le pidieron y qué huéspedes. */
export function calendarioEnMemoria(
  habitaciones: readonly HabitacionDelCalendario[],
  estadias: readonly EstadiaEnCalendario[],
  ahora: string,
  apartadas: readonly ApartadaEnCalendario[] = [],
  dejadas: readonly DejadaEnCalendario[] = [],
) {
  const pedidos: Ventana[] = [];
  const nombrados: (readonly string[])[] = [];
  const consultar = new ConsultarCalendario(
    {
      leer: (_, ventana) => {
        pedidos.push(ventana);
        const tipos = [{ tipoId: uuid(1), nombre: 'Doble', capacidad: 2 }];
        return Promise.resolve({ pisos: [], tipos, habitaciones, estadias, apartadas, dejadas });
      },
    },
    {
      leer: (_, ids) => {
        nombrados.push(ids);
        return Promise.resolve(
          new Map([
            [ANA, { nombre: 'Ana Pérez', autoriza: true, cubreCompania: true }],
            [RETIRADO, { nombre: 'Luis', autoriza: false, cubreCompania: false }],
          ]),
        );
      },
    },
    { leer: () => Promise.resolve(new Map([[ANDINOS, 'Transportes Andinos']])) },
    { ahora: () => new Date(ahora) },
  );
  return { consultar, pedidos, nombrados };
}
