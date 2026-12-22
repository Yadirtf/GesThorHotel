import { type ReactNode, useEffect } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import { pudoQuedar, vistaDe } from '../dominio/bandeja';
import { useEnvios } from './use-bandeja';

/** Va en la raíz: manda las reservas pedidas y, desde cualquier otra pantalla, avisa si una no quedó. */
export function EnviosDeReservas({
  sedeId,
  conAviso,
  enlaceReservas,
  alPendiente,
}: {
  readonly sedeId: string;
  readonly conAviso: boolean;
  readonly enlaceReservas: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const { envios, pendientes } = useEnvios(sedeId);
  useEffect(() => {
    alPendiente(pendientes);
    return () => {
      alPendiente(false);
    };
  }, [pendientes, alPendiente]);
  if (!conAviso) return null;
  const rechazos = envios.flatMap(({ estado }) =>
    estado.fase === 'rechazada' ? [estado.rechazo] : [],
  );
  const noQuedo = rechazos.some((rechazo) => !pudoQuedar(rechazo));
  if (rechazos.length === 0 && !envios.map(vistaDe).includes('sin-confirmar')) return null;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-6">
      <Aviso
        tono={noQuedo ? 'peligro' : 'advertencia'}
        titulo={
          noQuedo
            ? 'Una reserva no quedó'
            : rechazos.length > 0
              ? 'Revisa si una reserva quedó'
              : 'Una reserva sigue sin confirmar'
        }
      >
        {enlaceReservas}
      </Aviso>
    </div>
  );
}
