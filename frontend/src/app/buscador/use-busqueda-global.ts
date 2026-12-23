import { useState } from 'react';

import { useTextoQuieto } from '@/compartido/ui/use-texto-quieto';
import { useBuscarHuespedes } from '@/funcionalidades/huespedes';
import { useBuscarHabitaciones } from '@/funcionalidades/limpieza';
import { useBuscarReserva } from '@/funcionalidades/reservas';

import { leerTexto } from './leer-texto';
import { resumir } from './resumen';

/** Un número se escribe entero antes de que sirva: cada consulta a medias gasta el tope de la persona. */
const ESPERA_MS = { letras: 300, numero: 600 } as const;

/** Dónde se buscan reservas y habitaciones. El nombre, solo si entra a varias: con una sola sobra. */
export interface SedeBuscada {
  readonly sedeId: string;
  readonly nombre: string | null;
}

export interface QuienBusca {
  readonly sedeId: string;
  readonly conPin: boolean;
  /** Si esa pantalla está en su menú. */
  readonly puede: (ruta: string) => boolean;
}

/** Lo escrito y lo que respondió cada funcionalidad. Se borra al cerrar: nada de esto se guarda. */
export function useBusquedaGlobal({ sedeId, conPin, puede }: QuienBusca) {
  const [texto, setTexto] = useState('');
  const limpio = texto.trim().replace(/\s+/g, ' ');
  const espera = /\p{N}/u.test(limpio) ? ESPERA_MS.numero : ESPERA_MS.letras;
  const { quieto, alDia, asentar } = useTextoQuieto(limpio, espera);
  const { texto: buscado, solo } = leerTexto(quieto);
  const huespedes = puede('/huespedes') && !solo;
  const reserva = useBuscarReserva(sedeId, buscado, puede('/reservas') && solo !== 'habitacion');
  const habitaciones = useBuscarHabitaciones(
    sedeId,
    buscado,
    puede('/limpieza') && solo !== 'reserva',
  );
  const personas = useBuscarHuespedes(buscado, { activo: huespedes, conPin });
  const grupos = [reserva, habitaciones, personas];
  return {
    texto,
    setTexto,
    /** Sin «hab» ni «reserva»: lo que de verdad se buscó. */
    buscado,
    alDia,
    asentar,
    reserva,
    habitaciones,
    personas,
    ...resumir(limpio, alDia, grupos, { huespedes, conPin }),
    reintentar: () => {
      for (const grupo of grupos) if (grupo.estado === 'sin-conexion') grupo.reintentar();
    },
  };
}
