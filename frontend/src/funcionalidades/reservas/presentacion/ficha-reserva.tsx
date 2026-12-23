import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha } from '@/compartido/ui/lista-fichas';

import { type Accion, accionesDe } from '../dominio/cancelacion';
import type { Pregunta } from '../dominio/envio-cancelar';
import { textoPlan } from '../dominio/planes';
import type { Reserva } from '../dominio/reserva';
import { textoEstadia } from '../dominio/textos-reserva';
import { textoCancelada, textoPorCobrar } from './textos-cancelar';

const TEXTO_ACCION: Readonly<Record<Accion, { readonly boton: string; readonly de: string }>> = {
  cancelar: { boton: 'Cancelar reserva', de: ' ' },
  'no-llego': { boton: 'No llegó', de: ', reserva ' },
};

/** Una reserva y lo que hoy se puede hacer con ella. */
export function FichaReserva({
  reserva,
  hoy,
  enlaceCuenta,
  enlaceCalendario,
  alPedir,
}: {
  readonly reserva: Reserva;
  readonly hoy: Fecha;
  readonly enlaceCuenta: ReactNode;
  readonly enlaceCalendario: ReactNode;
  readonly alPedir: (pregunta: Pregunta) => void;
}) {
  const { numero, tipo, personas, huesped, plan, total, cancelacion, cancelable } = reserva;
  const nombre = huesped ?? 'Sin datos del huésped';
  return (
    <Ficha
      titulo={nombre}
      atenuada={cancelacion !== null}
      insignias={
        cancelacion ? (
          <InsigniaEstado tono="neutro">{textoCancelada(cancelacion)}</InsigniaEstado>
        ) : null
      }
      detalles={[
        `Reserva ${numero} · ${tipo} · ${textoPersonas(personas)}`,
        textoEstadia(reserva, hoy),
        ...(plan ? [`Plan: ${textoPlan(plan)}`] : []),
      ]}
      accion={
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end">
          <p className="font-semibold tabular-nums">
            {cancelacion ? textoPorCobrar(cancelacion) : textoDinero(total)}
          </p>
          <div className="flex max-w-full flex-wrap justify-end gap-2 *:max-w-full *:whitespace-normal sm:flex-col sm:items-end">
            {enlaceCuenta}
            {enlaceCalendario}
            {accionesDe(cancelable).map((accion) => (
              <Boton
                key={accion}
                variante="secundario"
                aria-label={`${TEXTO_ACCION[accion].boton}${TEXTO_ACCION[accion].de}${numero}, ${nombre}`}
                onClick={() => {
                  alPedir({ reserva, accion });
                }}
              >
                {TEXTO_ACCION[accion].boton}
              </Boton>
            ))}
          </div>
        </div>
      }
    />
  );
}
