import { type Fecha, sumarDias } from '@gesthor/dominio';
import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';
import type { HuecoElegido } from '@/funcionalidades/reservas';

import type { Calendario, HabitacionCalendario } from '../dominio/calendario';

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

/** Reservar o recibir en el hueco que se tocó. */
export function useHuecos(
  calendario: Calendario,
  /** En la lista del día hay un botón para cada cosa; en la cuadrícula, un solo toque: se pregunta. */
  unSoloToque: boolean,
  salidas: {
    readonly alRecibir: (hueco: HuecoElegido) => void;
    readonly alReservar: (hueco: HuecoElegido) => void;
  },
) {
  const [porDecidir, setPorDecidir] = useState<HuecoElegido | null>(null);
  return {
    huecos: {
      alReservar: (habitacion: HabitacionCalendario, noche: Fecha) => {
        const hueco = huecoDe(habitacion, noche, calendario);
        if (unSoloToque && noche === calendario.hoy) setPorDecidir(hueco);
        else salidas.alReservar(hueco);
      },
      alRecibir: (habitacion: HabitacionCalendario) => {
        salidas.alRecibir(huecoDe(habitacion, calendario.hoy, calendario));
      },
    },
    hojaHueco: (
      <HojaHuecoHoy
        {...salidas}
        hueco={porDecidir}
        alCerrar={() => {
          setPorDecidir(null);
        }}
      />
    ),
  };
}

/** Un hueco de esta noche: puede ser para quien ya está en recepción o para quien va a llegar (#103). */
function HojaHuecoHoy({
  hueco,
  alRecibir,
  alReservar,
  alCerrar,
}: {
  /** null: cerrada. */
  readonly hueco: HuecoElegido | null;
  readonly alRecibir: (hueco: HuecoElegido) => void;
  readonly alReservar: (hueco: HuecoElegido) => void;
  readonly alCerrar: () => void;
}) {
  return (
    <HojaInferior
      abierto={hueco !== null}
      alCerrar={alCerrar}
      titulo={`Habitación ${hueco?.habitacion.numero ?? ''}`}
      centradaEnEscritorio
    >
      {hueco ? (
        <div className="grid gap-3">
          <p className="text-texto-suave">¿El huésped ya está en el hotel?</p>
          <Boton
            onClick={() => {
              alRecibir(hueco);
            }}
          >
            Sí, recibirlo ahora
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              alReservar(hueco);
            }}
          >
            No, reservar desde hoy
          </Boton>
        </div>
      ) : null}
    </HojaInferior>
  );
}
