import { useEffect, useEffectEvent, useRef } from 'react';

import type { Calendario } from '../dominio/calendario';
import { seCambia } from '@/funcionalidades/reservas';
import type { EstadiaAbierta } from './hoja-estadia';

/** Quien llega desde la lista de reservas para cambiar una no la tiene que buscar otra vez: se abre su pregunta. */
export function useAbrirElegida({
  calendario,
  elegida,
  alAbrir,
}: {
  readonly calendario: Calendario;
  readonly elegida: { readonly numero: number; readonly vez: string } | null;
  readonly alAbrir: (abierta: EstadiaAbierta) => void;
}) {
  const atendida = useRef<string | null>(null);
  const abrir = useEffectEvent(({ numero }: { readonly numero: number }) => {
    for (const habitacion of calendario.habitaciones) {
      const estadia = habitacion.estadias.find((e) => e.numero === numero);
      if (estadia && seCambia(estadia, calendario.hoy)) alAbrir({ estadia, habitacion });
    }
  });
  useEffect(() => {
    // Una vez por cada llegada: el calendario se vuelve a leer solo y no debe abrirla de nuevo.
    if (!elegida || atendida.current === elegida.vez) return;
    atendida.current = elegida.vez;
    abrir(elegida);
  }, [elegida]);
}
