import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { cargosDe, type Folio } from '../dominio/folio';
import type { Renglon } from './textos-folio';

/** Lo primero que se busca: cuánto falta. */
export function TarjetaSaldo({
  folio,
  children,
}: {
  readonly folio: Folio;
  readonly children?: ReactNode;
}) {
  const { saldo, pagos } = folio;
  const aFavor = saldo.esNegativo();
  return (
    <Tarjeta className="space-y-4" aria-label="Saldo">
      <div className="space-y-1">
        {saldo.esCero() ? (
          <p className="font-titulo text-titulo font-semibold">Todo pagado</p>
        ) : (
          <p>
            <span className="block font-medium text-texto-suave">
              {aFavor ? 'A favor del huésped' : 'Falta por pagar'}
            </span>{' '}
            <span className="block font-titulo text-titulo font-semibold tabular-nums">
              {textoDinero(aFavor ? saldo.negar() : saldo)}
            </span>
          </p>
        )}
        <p className="text-detalle text-texto-suave tabular-nums">
          Cargos {textoDinero(cargosDe(folio))} · Pagos {textoDinero(pagos)}
        </p>
      </div>
      {aFavor ? (
        <p className="text-detalle text-texto-suave">
          Queda anotado. La devolución todavía no se registra aquí.
        </p>
      ) : null}
      {children}
    </Tarjeta>
  );
}

/** Los cargos o los pagos, uno debajo de otro como en una suma. */
export function Renglones({
  titulo,
  renglones,
  vacio,
}: {
  readonly titulo: string;
  readonly renglones: readonly Renglon[];
  readonly vacio: string;
}) {
  return (
    <Tarjeta className="space-y-2" aria-label={titulo}>
      <h2 className="font-titulo text-subtitulo font-semibold">{titulo}</h2>
      {renglones.length === 0 ? (
        <p className="text-texto-suave">{vacio}</p>
      ) : (
        <ul className="divide-y divide-borde">
          {renglones.map(({ id, que, detalle, monto }) => (
            <li key={id} className="flex flex-wrap items-start justify-between gap-x-4 py-3">
              <div className="min-w-0 flex-1 basis-32">
                <p className="font-medium wrap-break-word">{que}</p>
                <p className="text-detalle text-texto-suave">{detalle}</p>
              </div>
              <p className="shrink-0 font-semibold tabular-nums">{textoDinero(monto)}</p>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}
