import { diasEntre } from '@gesthor/dominio';
import { useState } from 'react';

import { cn } from '@/compartido/ui/cn';
import type { AccesoListo } from '@/funcionalidades/acceso';
import type { HuecoElegido } from '@/funcionalidades/reservas';

import type { Calendario, HabitacionCalendario } from '../dominio/calendario';
import { DIAS, type Modo, type VistaCalendario } from '../dominio/ventana';
import { type AccionesCalendario, Cuadricula } from './cuadricula';
import { useHojaApartada } from './hoja-apartada';
import { type EstadiaAbierta, HojaEstadia } from './hoja-estadia';
import { useHuecos } from './hoja-hueco-hoy';
import { Leyenda } from './leyenda';
import { ListaDia } from './lista-dia';
import type { PropiedadesPaginaCalendario } from './pagina-calendario';
import { useMover } from './use-mover';

interface PropiedadesDias {
  readonly calendario: Calendario;
  readonly sede: AccesoListo['sede'];
  readonly conPin: boolean;
  readonly modo: Modo;
  /** Se movió una reserva: hay que volver a leer. */
  readonly alCambiarReserva: () => Promise<void>;
  readonly vista: VistaCalendario;
  /** Lo que se ve es de los días anteriores mientras llegan los que se pidieron. */
  readonly cambiandoDias: boolean;
  readonly alCambiar: (vista: VistaCalendario) => void;
  readonly alReservar: (hueco: HuecoElegido) => void;
  /** Entregarla ahora a quien llegó sin reserva (#103). */
  readonly alRecibir: (hueco: HuecoElegido) => void;
  readonly enlaceReserva: PropiedadesPaginaCalendario['enlaceReserva'];
  readonly enlaceCuenta: PropiedadesPaginaCalendario['enlaceCuenta'];
  readonly enlaceCheckIn: PropiedadesPaginaCalendario['enlaceCheckIn'];
  readonly enlaceGrupo: PropiedadesPaginaCalendario['enlaceGrupo'];
  readonly enlaceHabitacion: PropiedadesPaginaCalendario['enlaceHabitacion'];
  readonly alPasar: PropiedadesPaginaCalendario['alPasar'];
  readonly porCambiar: PropiedadesPaginaCalendario['porCambiar'];
}

/** Al cambiar de tamaño, los días que había no son los de esta forma: se espera a los suyos. */
const cabe = ({ desde, hasta }: Calendario, modo: Modo): boolean =>
  modo !== 'dia' && [DIAS.semana, DIAS['dos-semanas']].includes(diasEntre(desde, hasta));

/** La cuadrícula o la lista de un día, según quepa, y la reserva que se toque. */
export function DiasDelCalendario({
  calendario,
  sede,
  conPin,
  modo,
  vista,
  cambiandoDias,
  alCambiarReserva,
  alCambiar,
  enlaceReserva,
  enlaceCuenta,
  enlaceCheckIn,
  enlaceGrupo,
  enlaceHabitacion,
  alPasar,
  porCambiar,
  ...salidas
}: PropiedadesDias) {
  const { huecos, hojaHueco } = useHuecos(calendario, cabe(calendario, modo), salidas);
  const [abierta, setAbierta] = useState<EstadiaAbierta | null>(null);
  const { alVerApartada, hojaApartada } = useHojaApartada(calendario.hoy, enlaceGrupo);
  const { mover, soltar, moviendo } = useMover({
    calendario,
    sedeId: sede.sedeId,
    ...{ conPin, modo, vista, alCambiar, alCambiarReserva, alPasar },
    porCambiar: cambiandoDias ? null : porCambiar,
  });
  const acciones = {
    alAbrir: (estadia: EstadiaAbierta['estadia'], habitacion: HabitacionCalendario) => {
      setAbierta({ estadia, habitacion });
    },
    alVerApartada,
    ...huecos,
  };
  return (
    <div
      aria-busy={cambiandoDias || undefined}
      // Con el aviso flotando, las últimas filas se pueden subir para verlas.
      className={cn(
        'space-y-4 transition-opacity has-data-flotante:pb-32',
        cambiandoDias && 'opacity-60',
      )}
    >
      {moviendo}
      <LosDias {...{ calendario, modo, vista, alCambiar }} {...acciones} alSoltar={soltar} />
      {hojaApartada}
      {hojaHueco}
      <HojaEstadia
        abierta={abierta}
        {...{ calendario, enlaceReserva, enlaceCuenta, enlaceCheckIn, enlaceHabitacion }}
        alMover={(que) => {
          setAbierta(null);
          mover(que);
        }}
        alCerrar={() => {
          setAbierta(null);
        }}
      />
    </div>
  );
}

/** La cuadrícula si caben una o dos semanas; si no, la lista de un día. */
const LosDias = ({
  modo,
  ...propiedades
}: AccionesCalendario & Pick<PropiedadesDias, 'calendario' | 'modo' | 'vista' | 'alCambiar'>) =>
  cabe(propiedades.calendario, modo) ? (
    <>
      <Leyenda />
      <Cuadricula {...propiedades} por={propiedades.vista.por ?? 'piso'} />
    </>
  ) : (
    <ListaDia {...propiedades} />
  );
