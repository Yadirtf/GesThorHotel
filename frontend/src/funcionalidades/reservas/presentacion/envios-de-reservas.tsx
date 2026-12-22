import { type ReactNode, useEffect } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import { vistaDe } from '../dominio/bandeja';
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
  const vistas = envios.map(vistaDe);
  const rechazada = vistas.includes('rechazada');
  if (!rechazada && !vistas.includes('sin-confirmar')) return null;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-6">
      <Aviso
        tono={rechazada ? 'peligro' : 'advertencia'}
        titulo={rechazada ? 'Una reserva no quedó' : 'Una reserva sigue sin confirmar'}
      >
        {enlaceReservas}
      </Aviso>
    </div>
  );
}
