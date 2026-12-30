import { Link } from '@tanstack/react-router';

import type { VistaCalendario } from '@/funcionalidades/calendario';
import type { VistaLlegadas } from '@/funcionalidades/llegadas';
import type { VistaReservas } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario } from './enlace-boton';

/** A pasar a otra habitación a quien ya está adentro (#103). */
export const EnlaceCambiarHabitacion = ({
  reservaId,
  ...deDonde
}: {
  readonly reservaId: string;
  /** De dónde se sale, para volver a lo mismo. */
  readonly delCalendario?: VistaCalendario;
  readonly deLlegadas?: VistaLlegadas;
  readonly deGrupo?: string;
  readonly deCierre?: boolean;
  readonly deReservas?: VistaReservas | undefined;
}) => (
  <Link
    to="/reservas/$reservaId/habitacion"
    params={{ reservaId }}
    state={deDonde}
    className={clasesEnlaceSecundario}
  >
    Cambiar de habitación
  </Link>
);
