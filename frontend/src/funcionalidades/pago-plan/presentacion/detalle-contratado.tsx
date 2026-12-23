import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import type { ReactNode } from 'react';

import { cn } from '@/compartido/ui/cn';

import type { SedeContratada } from '../dominio/orden';

const LISTA = new Intl.ListFormat('es-CO');
const MILES = new Intl.NumberFormat('es-CO', { useGrouping: 'always' });

/** Las sedes del hotel, para llamarlas por su nombre. */
export type SedesHotel = readonly { readonly sedeId: string; readonly nombre: string }[];

/** «lavandería y factura electrónica», para leer de corrido. */
export const nombrarModulos = (modulos: readonly string[]): string =>
  LISTA.format(modulos.map((m) => (CATALOGO_VIGENTE.buscar(m)?.nombre ?? m).toLowerCase()));

/** Lo contratado en cada sede. Con una sola, decir cuál sobra. */
export function SedesContratadas({
  sedes,
  hotel,
}: {
  readonly sedes: readonly SedeContratada[];
  readonly hotel: SedesHotel;
}) {
  const nombre = (sedeId: string | null, i: number) =>
    hotel.find((s) => s.sedeId === sedeId)?.nombre ??
    (sedeId === null ? `Sede ${i + 1}` : 'Una sede que ya no está activa');
  return (
    <ul className="space-y-1">
      {sedes.map((sede, i) => (
        <li key={i} className="break-words">
          {sedes.length > 1 ? `${nombre(sede.sedeId, i)}: ` : null}
          {contar(sede)}
        </li>
      ))}
    </ul>
  );
}

function contar({ habitaciones, modulos }: SedeContratada): string {
  const cuantas =
    habitaciones === 1 ? '1 habitación' : `${MILES.format(habitaciones)} habitaciones`;
  return modulos.length === 0 ? cuantas : `${cuantas}, con ${nombrarModulos(modulos)}`;
}

/** Un dato dentro de una `<dl>`: el nombre a la izquierda y el valor a la derecha. */
export function Linea({
  nombre,
  valor,
  className,
}: {
  readonly nombre: ReactNode;
  readonly valor: string;
  readonly className?: string;
}) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4', className)}>
      <dt>{nombre}</dt>
      <dd className="text-right tabular-nums">{valor}</dd>
    </div>
  );
}
