import type { Ref } from 'react';

import type { Fecha } from '@gesthor/dominio';

import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Movimiento } from '../dominio/actividad';
import { porDia } from '../dominio/por-dia';
import { type EnlaceFicha, Fila, Rutina } from './fila-actividad';

/** Un bloque por día, del más reciente al más antiguo. */
export function ListaActividad({
  movimientos,
  hoy,
  variasSedes,
  enlaceFicha,
  primeroNuevo,
}: {
  readonly movimientos: readonly Movimiento[];
  readonly hoy: Fecha;
  readonly variasSedes: boolean;
  readonly enlaceFicha: EnlaceFicha;
  /** El primero que trajo «Ver más»: recibe el foco. */
  readonly primeroNuevo: { readonly id: string | null; readonly ref: Ref<HTMLLIElement> };
}) {
  return porDia(movimientos, hoy).map(({ fecha, titulo, filas }) => (
    <Tarjeta key={fecha} aria-labelledby={`dia-${fecha}`} className="space-y-2">
      <h2 id={`dia-${fecha}`} className="font-titulo text-subtitulo font-semibold">
        {titulo}
      </h2>
      <ol className="divide-y divide-borde">
        {filas.map((fila) => {
          const nueva = fila.some(({ id }) => id === primeroNuevo.id);
          const [movimiento, ...resto] = fila;
          return movimiento ? (
            <li
              key={movimiento.id}
              {...(nueva ? { ref: primeroNuevo.ref, tabIndex: -1 } : {})}
              className="scroll-mt-24 py-3 last:pb-0"
            >
              {resto.length > 0 ? (
                <Rutina movimientos={fila} />
              ) : (
                <Fila
                  movimiento={movimiento}
                  hoy={hoy}
                  variasSedes={variasSedes}
                  enlaceFicha={enlaceFicha}
                />
              )}
            </li>
          ) : null;
        })}
      </ol>
    </Tarjeta>
  ));
}
