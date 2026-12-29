import { Link } from '@tanstack/react-router';

import type { VistaLlegadas } from '@/funcionalidades/llegadas';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from './enlace-boton';

/** A recibir a quien llegó sin reservar (#103). `texto`: dentro de una frase. */
export const EnlaceRecibir = ({
  deLlegadas,
  texto,
}: {
  readonly deLlegadas?: VistaLlegadas;
  readonly texto?: string;
}) => (
  <Link
    to="/reservas/recibir"
    state={deLlegadas ? { deLlegadas } : {}}
    className={texto ? clasesEnlaceTexto : clasesEnlaceSecundario}
  >
    {texto ?? 'Recibir sin reserva'}
  </Link>
);
