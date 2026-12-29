import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import type { HabitacionParaHoy } from '../../dominio/sin-reserva';
import type { MarcarLimpia } from '../llegada/seccion-habitacion';
import { porQueNoEstaLista } from '../llegada/textos-llegada';

/** Qué falta para entregar la que se eligió, y cuándo quedó lista. */
export function EstadoElegida({
  elegida,
  marcarLimpia,
  enlaceSalidas,
  releer,
}: {
  readonly elegida: HabitacionParaHoy | null;
  /** null si quien mira no marca habitaciones. */
  readonly marcarLimpia: MarcarLimpia | null;
  /** Donde se hace el check-out del anterior. */
  readonly enlaceSalidas: ReactNode;
  readonly releer: () => Promise<void>;
}) {
  /** La que se eligió sin estar lista: cuando quede, se avisa. */
  const [esperaba, setEsperaba] = useState<string | null>(null);
  const falta = elegida && !elegida.lista ? elegida.habitacionId : null;
  if (falta && esperaba !== falta) setEsperaba(falta);
  const quedoLista = elegida?.lista === true && esperaba === elegida.habitacionId;
  return (
    <>
      <p aria-live="polite" className="font-medium empty:hidden">
        {quedoLista ? `La ${elegida.numero} ya está lista.` : null}
      </p>
      {elegida ? <QueFalta {...{ elegida, marcarLimpia, enlaceSalidas, releer }} /> : null}
    </>
  );
}

function QueFalta({
  elegida,
  marcarLimpia,
  enlaceSalidas,
  releer,
}: {
  readonly elegida: HabitacionParaHoy;
  readonly marcarLimpia: MarcarLimpia | null;
  readonly enlaceSalidas: ReactNode;
  readonly releer: () => Promise<void>;
}) {
  const { numero, lista, porSalir } = elegida;
  if (porSalir) {
    return (
      <Aviso tono="advertencia" titulo="Falta el check-out del huésped anterior">
        <p>
          {lista
            ? `Comprueba que ya se fue antes de entregar la ${numero}, o elige otra.`
            : 'Hazlo primero o elige otra.'}
        </p>
        <div className="mt-3 flex flex-wrap">{enlaceSalidas}</div>
      </Aviso>
    );
  }
  if (lista) return null;
  const { titulo, detalle } = porQueNoEstaLista(elegida);
  const seLimpia = elegida.estado !== 'fuera-de-servicio';
  return (
    <Aviso tono="advertencia" titulo={titulo}>
      <p>{marcarLimpia || !seLimpia ? detalle : 'Pídele a limpieza que la marque.'}</p>
      {seLimpia && marcarLimpia ? (
        <div className="mt-3 flex flex-wrap gap-3">{marcarLimpia(elegida, releer)}</div>
      ) : null}
    </Aviso>
  );
}
