import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { EstadoDeCuenta } from '../dominio/estado-de-cuenta';
import { textosCredito } from './textos-estado';

/** Lo primero que se busca: cuánto debe. */
export function ResumenDeuda({
  estado,
  sede,
  variasSedes,
  children,
}: {
  readonly estado: EstadoDeCuenta;
  readonly sede: string;
  readonly variasSedes: boolean;
  readonly children?: ReactNode;
}) {
  const { saldo, saldoEnSede, enOtrasSedes } = estado;
  return (
    <Tarjeta className="space-y-4" aria-label="Lo que debe">
      {saldo.esCero() ? (
        <p className="font-titulo text-titulo font-semibold">No debe nada</p>
      ) : (
        <p>
          <span className="block font-medium text-texto-suave">
            {variasSedes ? 'Debe en total' : 'Debe'}
          </span>{' '}
          <span className="block font-titulo text-titulo font-semibold tabular-nums">
            {textoDinero(saldo)}
          </span>
        </p>
      )}
      {variasSedes && !saldo.esCero() ? (
        <p className="tabular-nums">
          En {sede}: {textoDinero(saldoEnSede)}
        </p>
      ) : null}
      <div className="space-y-1 text-detalle text-texto-suave tabular-nums">
        {enOtrasSedes.esCero() ? null : <p>En sedes que no ves: {textoDinero(enOtrasSedes)}</p>}
        {textosCredito(estado).map((texto) => (
          <p key={texto}>{texto}</p>
        ))}
      </div>
      {children}
    </Tarjeta>
  );
}
