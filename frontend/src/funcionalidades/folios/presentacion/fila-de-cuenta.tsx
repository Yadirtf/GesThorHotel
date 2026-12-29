import type { Dinero } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

/** Un renglón con su valor. Lo anulado sigue en su lugar, tachado: explica por qué cambió la cuenta. */
export function FilaDeCuenta({
  que,
  detalle,
  quien = null,
  monto,
  resta = false,
  anulado,
  children,
}: {
  readonly que: string;
  readonly detalle: string;
  readonly quien?: string | null;
  readonly monto: Dinero;
  readonly resta?: boolean;
  readonly anulado: { readonly estado: string; readonly detalle: string } | null;
  /** Lo que se puede hacer con él mientras cuente. */
  readonly children?: ReactNode;
}) {
  const valor = textoDinero(monto);
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 py-3">
      <div className="min-w-0 flex-1 basis-32">
        <p className={`font-medium wrap-break-word ${anulado ? 'text-texto-suave' : ''}`}>{que}</p>
        <p className="text-detalle text-texto-suave">{detalle}</p>
        {quien ? <p className="text-detalle font-medium tabular-nums">{quien}</p> : null}
        {anulado ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-detalle text-texto-suave">
            <InsigniaEstado tono="neutro">{anulado.estado}</InsigniaEstado> {anulado.detalle}
          </p>
        ) : null}
      </div>
      <div className="ml-auto flex shrink-0 flex-col items-end">
        {anulado ? (
          <p className="text-texto-suave tabular-nums">
            <span className="sr-only">No suma: </span>
            <s>{valor}</s>
          </p>
        ) : (
          <p className="font-semibold tabular-nums">
            {resta ? (
              <>
                <span className="sr-only">menos </span>
                <span aria-hidden="true">− </span>
              </>
            ) : null}
            {valor}
          </p>
        )}
        {anulado ? null : children}
      </div>
    </li>
  );
}
