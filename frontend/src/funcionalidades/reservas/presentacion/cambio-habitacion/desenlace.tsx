import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { porQueSigue } from './textos-cambio-habitacion';
import type { EnvioDeCambio, useEnviarCambio } from './use-enviar-cambio';

/** Reemplaza el formulario: elegir otra ahora podría chocar con lo que quizá ya quedó. */
export function CambioEnDuda({
  envio: { duda, enviando, reintentar },
}: {
  readonly envio: ReturnType<typeof useEnviarCambio>;
}) {
  if (!duda) return null;
  return (
    <ZonaEnfocada>
      <Aviso tono="advertencia" titulo="No sabemos si quedó el cambio">
        <p>
          No entregues la llave de la {duda.envio.nueva} todavía. Reintentar no lo hace dos veces.
        </p>
        <p role="status" className="mt-2 empty:hidden">
          {duda.intentos > 1 && !enviando ? porQueSigue(duda.error) : null}
        </p>
        <Boton className="mt-4" cargando={enviando} onClick={reintentar}>
          {enviando ? 'Preguntando…' : 'Reintentar'}
        </Boton>
      </Aviso>
    </ZonaEnfocada>
  );
}

export function YaCambio({
  quien,
  cual: { anterior, nueva, pedido },
  enlaceCheckIn,
  enlaceLimpieza,
}: {
  readonly quien: string;
  readonly cual: EnvioDeCambio;
  readonly enlaceCheckIn: ReactNode;
  /** null si quien mira no puede dejarla fuera de servicio. */
  readonly enlaceLimpieza: ReactNode;
}) {
  const siguePorArreglar = pedido.motivo === 'dano' && enlaceLimpieza !== null;
  return (
    <ZonaEnfocada>
      <Aviso tono="exito" titulo={`${quien} ya está en la ${nueva}`}>
        <p>
          Entrégale la llave nueva y recibe la de la {anterior}, que quedó por limpiar.
          {siguePorArreglar ? ' Si no se puede usar, déjala fuera de servicio.' : ''}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {enlaceCheckIn}
          {siguePorArreglar ? enlaceLimpieza : null}
        </div>
      </Aviso>
    </ZonaEnfocada>
  );
}
