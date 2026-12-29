import { useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import {
  type MotivoDeCambio,
  type PreparacionDeCambio,
  validarCambio,
} from '../../dominio/cambio-habitacion';
import type { useEnviarCambio } from './use-enviar-cambio';

/** Lo que se va eligiendo: a cuál pasa y por qué. Releer no lo toca. */
export function useCambioHabitacion(
  { reserva: { reservaId }, version, habitacion, libres }: PreparacionDeCambio,
  /** La que ya se señaló en el calendario. */
  propuesta: string | null,
  envio: ReturnType<typeof useEnviarCambio>,
) {
  const refPantalla = useRef<HTMLDivElement>(null);
  const [marcada, setMarcada] = useState(() => {
    const suya = libres.find((h) => h.habitacionId === propuesta);
    return suya ? { habitacionId: suya.habitacionId, numero: suya.numero } : null;
  });
  const [motivo, setMotivo] = useState<MotivoDeCambio | null>(null);
  const [intentado, setIntentado] = useState(false);
  const elegida = libres.find((h) => h.habitacionId === marcada?.habitacionId) ?? null;
  const falta = validarCambio(elegida, motivo);
  const { rechazo } = envio;
  return {
    ...{ refPantalla, elegida, motivo, setMotivo, envio },
    errores: intentado ? falta : {},
    /** Se había elegido y mientras tanto la tomaron. Si la API ya lo dijo, no se repite. */
    perdida: marcada && !elegida && rechazo?.numero !== marcada.numero ? marcada.numero : null,
    /** Se señaló en el calendario y no se puede. Al recargar después del cambio, ya está en ella. */
    noSirvio: propuesta !== null && marcada === null && propuesta !== habitacion.habitacionId,
    elegir: (habitacionId: string) => {
      if (habitacionId !== marcada?.habitacionId) envio.olvidar();
      const cual = libres.find((h) => h.habitacionId === habitacionId);
      if (cual) setMarcada({ habitacionId, numero: cual.numero });
    },
    confirmar: () => {
      if (!elegida || !motivo || Object.keys(falta).length > 0) {
        setIntentado(true);
        envio.olvidar();
        enfocarPrimerError(refPantalla.current);
        return;
      }
      envio.enviar({
        pedido: { reservaId, habitacionId: elegida.habitacionId, versionVista: version, motivo },
        ...{ anterior: habitacion.numero, nueva: elegida.numero },
      });
    },
  };
}
export type CambioHabitacion = ReturnType<typeof useCambioHabitacion>;
