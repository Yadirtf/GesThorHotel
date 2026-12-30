import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import type { InformeOcupacion } from '../dominio/ocupacion';

export type Falta = 'datos' | 'habitaciones';
/** Por qué no hay nada que contar; null si lo hay. Cero ventas con habitaciones sí es un dato. */
export function queFalta({ dias, cumplido, porVenir }: InformeOcupacion): Falta | null {
  if (dias.every((d) => d.estado === 'sin-datos')) return 'datos';
  return cumplido.habitaciones + porVenir.habitaciones > 0 ? null : 'habitaciones';
}

/** Lo que resuelve cada falta; null si a esa persona no le toca. */
export interface EnlacesOcupacion {
  readonly agregarHabitaciones: ReactNode;
  readonly nuevaReserva: ReactNode;
}

export function OcupacionVacia({
  falta,
  enlaces,
  esEsteMes,
  alVerEsteMes,
}: {
  readonly falta: Falta;
  readonly enlaces: EnlacesOcupacion;
  readonly esEsteMes: boolean;
  readonly alVerEsteMes: () => void;
}) {
  if (falta === 'habitaciones') {
    return (
      <EstadoVacio
        icono="grafica"
        titulo="Aún no hay habitaciones en esta sede"
        descripcion={
          enlaces.agregarHabitaciones
            ? 'Cuando las agregues, aquí verás cuánto se llenan.'
            : 'Cuando el dueño o el administrador las agreguen, aquí verás cuánto se llenan.'
        }
        accion={enlaces.agregarHabitaciones}
      />
    );
  }
  return (
    <EstadoVacio
      icono="grafica"
      titulo="No hay datos en estas fechas"
      descripcion="Son de antes de que el hotel empezara a usar GesThorHotel, o todavía no hay reservas."
      accion={
        esEsteMes ? (
          enlaces.nuevaReserva
        ) : (
          <Boton variante="secundario" onClick={alVerEsteMes}>
            Ver este mes
          </Boton>
        )
      }
    />
  );
}
