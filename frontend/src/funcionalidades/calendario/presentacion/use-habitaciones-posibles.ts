import { diasEntre, type Fecha } from '@gesthor/dominio';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import type { HabitacionesPosibles } from '@/funcionalidades/reservas';

import type { Calendario } from '../dominio/calendario';
import { posiblesPara } from '../dominio/posibles';
import { seAlcanzaAVer } from '../dominio/ventana';
import { useServicioCalendario } from './contexto-calendario';
import type { EstadiaAbierta } from './hoja-estadia';

interface Noches {
  readonly entrada: Fecha;
  readonly salida: Fecha;
}

const abarca = ({ desde, hasta }: Calendario, { entrada, salida }: Noches): boolean =>
  desde <= entrada && salida <= hasta;

/**
 * Las habitaciones a las que se puede pasar una reserva. Si las noches que se piden no están a la vista, se leen
 * aparte: ofrecer una que nadie ha mirado haría probarlas una por una con el huésped esperando.
 */
export function useHabitacionesPosibles(calendario: Calendario, sedeId: string, conPin: boolean) {
  const servicio = useServicioCalendario();
  const [pedidas, setPedidas] = useState<Noches | null>(null);
  const { hoy, tipos } = calendario;
  const aparte =
    pedidas && !abarca(calendario, pedidas) && seAlcanzaAVer(pedidas, hoy, conPin) ? pedidas : null;
  const consulta = useQuery({
    queryKey: ['calendario', sedeId, 'posibles', aparte?.entrada, aparte?.salida],
    queryFn: () => aparte && servicio.ver(aparte.entrada, diasEntre(aparte.entrada, aparte.salida)),
    enabled: aparte !== null,
    retry: false,
    // Lleva nombres de huéspedes.
    gcTime: 0,
    staleTime: 0,
  });
  const leido = aparte && consulta.data?.ok ? consulta.data.valor : null;
  const nombre = (tipoId: string) => tipos.find((t) => t.tipoId === tipoId)?.nombre ?? 'Otro tipo';

  const para = (
    { estadia, habitacion }: EstadiaAbierta,
    noches: Noches,
    elegida: string,
  ): HabitacionesPosibles => {
    const visto = [calendario, leido].find((c) => c && abarca(c, noches));
    const habitaciones = posiblesPara(
      visto ?? calendario,
      ...([estadia, habitacion, elegida, noches] as const),
    ).map(({ habitacionId, numero, tipoId }) => ({
      ...{ habitacionId, numero },
      tipo: nombre(tipoId),
    }));
    if (!visto) {
      return {
        habitaciones,
        ayuda: consulta.isFetching
          ? 'Mirando cuáles están libres…'
          : 'Aún no sabemos cuáles están libres en esas fechas: al elegir una te decimos.',
      };
    }
    return habitaciones.length > 1
      ? { habitaciones }
      : { habitaciones, ayuda: 'No hay otra libre donde quepan en esas noches.' };
  };
  return { para, pedir: setPedidas };
}
