import { Dinero } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { cargosPorRepartir, estaDividida } from '../dominio/cuentas';
import { cargosDe, conSaldoAFavor, devueltoDe, type Folio, lasQueDeben } from '../dominio/folio';
import { EstadoFactura } from './estado-factura';
import { nombreCuenta, textoQuePaga, textoSuSaldo } from './textos-cuentas';

/** Si algo lo debe la empresa, nadie ha pagado todo: solo no hay nada que cobrarle al huésped. */
function enCero(trasladado: Dinero, devuelto: Dinero): string {
  if (!trasladado.esCero()) return 'Nada por cobrar aquí';
  return devuelto.esCero() ? 'Todo pagado' : 'Cuenta en cero';
}

/** Lo primero que se busca: cuánto falta. */
export function TarjetaSaldo({
  folio,
  children,
}: {
  readonly folio: Folio;
  readonly children?: ReactNode;
}) {
  const { cuentas, pagos, trasladado } = folio;
  const devuelto = devueltoDe(folio);
  const deben = lasQueDeben(folio);
  const tienen = conSaldoAFavor(folio);
  // Lo que una tiene a favor no baja lo que otra debe: no se restan.
  const aFavor = deben.length === 0 && tienen.length > 0;
  const saldo = (aFavor ? tienen : deben).reduce((suma, c) => suma.sumar(c.saldo), Dinero.cero());
  return (
    <Tarjeta className="space-y-4" aria-label="Saldo">
      <div className="space-y-1">
        {saldo.esCero() ? (
          <p className="font-titulo text-titulo font-semibold">{enCero(trasladado, devuelto)}</p>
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
          Cargos {textoDinero(cargosDe(folio))} · Pagos {textoDinero(pagos.sumar(devuelto))}
          {devuelto.esCero() ? null : ` · Devuelto ${textoDinero(devuelto)}`}
          {trasladado.esCero() ? null : ` · A cargo de la empresa ${textoDinero(trasladado)}`}
        </p>
      </div>
      {estaDividida(folio) ? (
        <ul className="divide-y divide-borde border-y border-borde">
          {cuentas.map((cuenta) => (
            <li key={cuenta.numero} className="flex flex-wrap justify-between gap-x-4 py-2">
              <span>
                {nombreCuenta(cuenta.numero)}{' '}
                <span className="block text-detalle text-texto-suave">
                  {textoQuePaga(folio, cuenta.numero)}
                </span>
              </span>
              <span className="ml-auto font-medium tabular-nums first-letter:uppercase">
                {textoSuSaldo(cuenta, cargosPorRepartir(folio), !trasladado.esCero())}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <EstadoFactura folio={folio} />
      {children}
    </Tarjeta>
  );
}
