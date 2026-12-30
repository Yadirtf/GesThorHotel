import { conFacturaAfuera } from '../dominio/cuentas';
import type { Folio } from '../dominio/folio';
import { textoDeQueFacturas } from './textos-cuentas';

/** Discreto y sin botón: sale en cada check-out, y aquí no hay nada que hacer con ella (#107). */
export function EstadoFactura({ folio }: { readonly folio: Folio }) {
  const numeros = conFacturaAfuera(folio);
  if (numeros.length === 0) return null;
  return (
    <p className="text-detalle text-texto-suave">
      <span className="font-medium text-texto">
        {textoDeQueFacturas(numeros, folio.cuentas.length)}:
      </span>{' '}
      {numeros.length === 1 ? 'se hace' : 'se hacen'} en el sistema que ya usa el hotel, no desde
      aquí.
    </p>
  );
}
