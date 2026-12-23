import { sumarDias } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import {
  AvisoCambio,
  DialogoCambiar,
  type ReservaPorCambiar,
  useCambiar,
} from '@/funcionalidades/reservas';

import type { Calendario } from '../dominio/calendario';
import { conCambio, type Modo, type VistaCalendario } from '../dominio/ventana';
import type { EstadiaAbierta } from './hoja-estadia';
import type { PropiedadesPaginaCalendario } from './pagina-calendario';
import { useAbrirElegida } from './use-abrir-elegida';
import { useHabitacionesPosibles } from './use-habitaciones-posibles';

const porCambiar = ({
  estadia: { reservaId, numero, huesped, entrada, salida, version },
  habitacion: { habitacionId, numero: habitacion },
}: EstadiaAbierta): ReservaPorCambiar => ({
  ...{ reservaId, numero, huesped, habitacion, version },
  lugar: { habitacionId, entrada, salida },
});

/** Pasar una reserva a otra habitación o a otras fechas: la pregunta y, al guardar, cómo quedó. */
export function useMover({
  calendario,
  sedeId,
  conPin,
  modo,
  alCambiarReserva,
  vista,
  alCambiar,
  porCambiar: elegidaEnReservas,
}: {
  readonly calendario: Calendario;
  readonly sedeId: string;
  readonly conPin: boolean;
  readonly modo: Modo;
  readonly alCambiarReserva: () => void;
  readonly vista: VistaCalendario;
  readonly alCambiar: (vista: VistaCalendario) => void;
  readonly porCambiar: PropiedadesPaginaCalendario['porCambiar'];
}): { readonly mover: (abierta: EstadiaAbierta) => void; readonly moviendo: ReactNode } {
  const [elegida, setElegida] = useState<EstadiaAbierta | null>(null);
  const cambiar = useCambiar(sedeId, alCambiarReserva);
  const posibles = useHabitacionesPosibles(calendario, sedeId, conPin);
  const { hoy, desde } = calendario;
  // En la lista se ve un solo día, aunque se lean más.
  const hasta = modo === 'dia' ? sumarDias(desde, 1) : calendario.hasta;
  const mover = (abierta: EstadiaAbierta) => {
    setElegida(abierta);
    posibles.pedir(abierta.estadia);
    cambiar.abrir(porCambiar(abierta));
  };
  useAbrirElegida({ calendario, elegida: elegidaEnReservas, alAbrir: mover });
  return {
    mover,
    moviendo: (
      <>
        <AvisoCambio
          cambiar={cambiar}
          hoy={hoy}
          irA={({ entrada, salida }) =>
            entrada < hasta && salida > desde
              ? null
              : () => {
                  alCambiar(conCambio(vista, { desde: entrada }));
                }
          }
        />
        {elegida && cambiar.abierta ? (
          <DialogoCambiar
            key={cambiar.abierta.reservaId}
            reserva={cambiar.abierta}
            {...{ cambiar, sedeId, hoy, conPin }}
            habitacionesPara={(noches, id) => posibles.para(elegida, noches, id)}
            alElegirNoches={posibles.pedir}
          />
        ) : null}
      </>
    ),
  };
}
