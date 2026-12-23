import { diasEntre, type Fecha, sumarDias } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import { cn } from '@/compartido/ui/cn';
import type { HuecoElegido } from '@/funcionalidades/reservas';

import type { Calendario, HabitacionCalendario } from '../dominio/calendario';
import { DIAS, type Modo, type VistaCalendario } from '../dominio/ventana';
import { Cuadricula } from './cuadricula';
import { type EstadiaAbierta, HojaEstadia } from './hoja-estadia';
import { Leyenda } from './leyenda';
import { ListaDia } from './lista-dia';

/** Una noche en esa habitación: lo demás se ajusta al reservar. */
function huecoDe(
  { habitacionId, numero, tipoId }: HabitacionCalendario,
  entrada: Fecha,
  { tipos }: Calendario,
): HuecoElegido {
  const capacidad = tipos.find((t) => t.tipoId === tipoId)?.capacidad ?? 1;
  return {
    ...{ entrada, salida: sumarDias(entrada, 1) },
    habitacion: { habitacionId, numero },
    tipo: { tipoId, capacidad },
  };
}

/** La cuadrícula o la lista de un día, según quepa, y la reserva que se toque. */
export function DiasDelCalendario({
  calendario,
  modo,
  vista,
  cambiandoDias,
  alReservar,
  alCambiar,
  enlaceReserva,
}: {
  readonly calendario: Calendario;
  readonly modo: Modo;
  readonly vista: VistaCalendario;
  /** Lo que se ve es de los días anteriores mientras llegan los que se pidieron. */
  readonly cambiandoDias: boolean;
  readonly alCambiar: (vista: VistaCalendario) => void;
  readonly alReservar: (hueco: HuecoElegido) => void;
  readonly enlaceReserva: (numero: number) => ReactNode;
}) {
  const [abierta, setAbierta] = useState<EstadiaAbierta | null>(null);
  const { tipos, hoy } = calendario;
  const acciones = {
    alAbrir: (estadia: EstadiaAbierta['estadia'], habitacion: HabitacionCalendario) => {
      setAbierta({ estadia, habitacion });
    },
    alReservar: (habitacion: HabitacionCalendario, noche: Fecha) => {
      alReservar(huecoDe(habitacion, noche, calendario));
    },
  };
  // Al cambiar de tamaño, los días que había no son los de esta forma: se espera a los suyos.
  const cabe =
    modo !== 'dia' &&
    [DIAS.semana, DIAS['dos-semanas']].includes(diasEntre(calendario.desde, calendario.hasta));
  return (
    <div
      aria-busy={cambiandoDias || undefined}
      className={cn('space-y-4 transition-opacity', cambiandoDias && 'opacity-60')}
    >
      {cabe ? (
        <>
          <Leyenda />
          <Cuadricula calendario={calendario} por={vista.por ?? 'piso'} {...acciones} />
        </>
      ) : (
        <ListaDia calendario={calendario} vista={vista} alCambiar={alCambiar} {...acciones} />
      )}
      <HojaEstadia
        abierta={abierta}
        tipos={tipos}
        hoy={hoy}
        enlaceReserva={enlaceReserva}
        alCerrar={() => {
          setAbierta(null);
        }}
      />
    </div>
  );
}
