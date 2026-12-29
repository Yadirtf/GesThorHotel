import { type Fecha, sumarDias } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import {
  AvisoCambio,
  DialogoCambiar,
  type Lugar,
  type ReservaPorCambiar,
  useCambiar,
  yaEmpezo,
} from '@/funcionalidades/reservas';

import type { Calendario } from '../dominio/calendario';
import { conCambio, type Modo, type VistaCalendario } from '../dominio/ventana';
import type { EstadiaAbierta } from './hoja-estadia';
import { enfocarReserva } from './medir-cuadricula';
import type { PropiedadesPaginaCalendario } from './pagina-calendario';
import type { AlSoltar, Destino } from './use-arrastrar';
import { useAbrirElegida } from './use-abrir-elegida';
import { useHabitacionesPosibles } from './use-habitaciones-posibles';

const porCambiar = ({
  estadia: { reservaId, numero, huesped, grupo, entrada, salida, version, alojado },
  habitacion: { habitacionId, numero: habitacion },
}: EstadiaAbierta): ReservaPorCambiar => ({
  ...{ reservaId, numero, huesped, grupo, habitacion, version },
  lugar: { habitacionId, entrada, salida, alojado },
});

const lugarDelDestino = ({ habitacion, entrada, salida }: Destino): Lugar => ({
  ...{ habitacionId: habitacion.habitacionId, entrada, salida },
});

/** Del mismo tipo y las mismas noches: el total no cambia y se deshace, así que no hay nada que preguntar. */
const hayQuePreguntar = ({ estadia, habitacion }: EstadiaAbierta, destino: Destino): boolean =>
  estadia.entrada !== destino.entrada ||
  estadia.salida !== destino.salida ||
  habitacion.tipoId !== destino.habitacion.tipoId;

/** Ya está adentro y se soltó sobre otra habitación. */
const pasaAOtra = ({ estadia, habitacion }: EstadiaAbierta, destino: Destino, hoy: Fecha) =>
  yaEmpezo(estadia, hoy) && destino.habitacion.habitacionId !== habitacion.habitacionId;

interface PropiedadesMover {
  readonly calendario: Calendario;
  readonly sedeId: string;
  readonly conPin: boolean;
  readonly modo: Modo;
  readonly alCambiarReserva: () => Promise<void>;
  readonly vista: VistaCalendario;
  readonly alCambiar: (vista: VistaCalendario) => void;
  readonly porCambiar: PropiedadesPaginaCalendario['porCambiar'];
  /** Quien ya está adentro pasa a otra en su propia pantalla, donde se dice por qué (#103). */
  readonly alPasar: PropiedadesPaginaCalendario['alPasar'];
}

interface Mover {
  readonly mover: (abierta: EstadiaAbierta) => void;
  readonly soltar: AlSoltar;
  readonly moviendo: ReactNode;
}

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
  alPasar,
}: PropiedadesMover): Mover {
  const [elegida, setElegida] = useState<EstadiaAbierta | null>(null);
  const cambiar = useCambiar(sedeId, alCambiarReserva);
  const posibles = useHabitacionesPosibles(calendario, sedeId, conPin);
  const { hoy, desde } = calendario;
  // En la lista se ve un solo día, aunque se lean más.
  const hasta = modo === 'dia' ? sumarDias(desde, 1) : calendario.hasta;
  const mover = (abierta: EstadiaAbierta, propuesto?: Lugar) => {
    setElegida(abierta);
    posibles.pedir(propuesto ?? abierta.estadia);
    cambiar.abrir(porCambiar(abierta), propuesto);
  };
  const irA = ({ entrada, salida }: Pick<Lugar, 'entrada' | 'salida'>) => {
    if (entrada < hasta && salida > desde) return null;
    return () => {
      alCambiar(conCambio(vista, { desde: entrada }));
    };
  };
  useAbrirElegida({ calendario, elegida: elegidaEnReservas, alAbrir: mover });
  return {
    mover,
    soltar: async (tomada, destino) => {
      if (pasaAOtra(tomada, destino, hoy)) {
        alPasar(tomada.estadia.reservaId, destino.habitacion.habitacionId);
        return;
      }
      const lugar = lugarDelDestino(destino);
      if (hayQuePreguntar(tomada, destino)) {
        mover(tomada, lugar);
        return;
      }
      // Si no se puede se abre la pregunta, con lo que se pidió y por qué no.
      setElegida(tomada);
      posibles.pedir(lugar);
      await cambiar.pasar(porCambiar(tomada), lugar, destino.habitacion.numero);
    },
    moviendo: (
      <>
        <AvisoCambio {...{ cambiar, hoy, irA }} alCerrar={enfocarReserva} />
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
