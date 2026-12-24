import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Movimiento } from '../dominio/folio';
import { nombreDe, type Renglon, textoAnulado } from './textos-folio';

type AlAnular = ((movimiento: Movimiento) => void) | null;

/** Los cargos o los pagos, uno debajo de otro como en una suma. */
export function Renglones({
  titulo,
  renglones,
  vacio,
  alAnular,
  children,
}: {
  readonly titulo: string;
  readonly renglones: readonly Renglon[];
  readonly vacio: string;
  /** null: quien mira no puede. */
  readonly alAnular: AlAnular;
  readonly children?: ReactNode;
}) {
  return (
    <Tarjeta className="space-y-2" aria-label={titulo}>
      <h2 className="font-titulo text-subtitulo font-semibold">{titulo}</h2>
      {renglones.length === 0 ? (
        <p className="text-texto-suave">{vacio}</p>
      ) : (
        <ul className="divide-y divide-borde">
          {renglones.map((renglon) => (
            <FilaRenglon key={renglon.id} renglon={renglon} alAnular={alAnular} />
          ))}
        </ul>
      )}
      {children}
    </Tarjeta>
  );
}

/** Lo anulado sigue en su lugar, tachado: explica por qué cambió la cuenta. */
function FilaRenglon({
  renglon: { que, detalle, monto, quien, resta, movimiento },
  alAnular,
}: {
  readonly renglon: Renglon;
  readonly alAnular: AlAnular;
}) {
  const anulado = movimiento && textoAnulado(movimiento);
  const valor = textoDinero(monto);
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 py-3">
      <div className="min-w-0 flex-1 basis-32">
        <p className={`font-medium wrap-break-word ${anulado ? 'text-texto-suave' : ''}`}>{que}</p>
        <p className="text-detalle text-texto-suave">{detalle}</p>
        {quien ? <p className="text-detalle font-medium tabular-nums">{quien}</p> : null}
        {anulado ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-detalle text-texto-suave">
            <InsigniaEstado tono="neutro">{resta ? 'Anulada' : 'Anulado'}</InsigniaEstado> {anulado}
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
        {movimiento && !anulado && alAnular ? (
          <Boton
            variante="fantasma"
            className="-mr-3"
            aria-label={`Anular ${nombreDe(movimiento)}, ${valor}`}
            onClick={() => {
              alAnular(movimiento);
            }}
          >
            Anular
          </Boton>
        ) : null}
      </div>
    </li>
  );
}
