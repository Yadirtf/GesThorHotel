import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { cargosDe, type Folio } from '../dominio/folio';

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
