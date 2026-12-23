import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import type { ReactNode } from 'react';

import { cn } from '@/compartido/ui/cn';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Orden, SedeContratada } from '../dominio/orden';

const LISTA = new Intl.ListFormat('es-CO');
const MILES = new Intl.NumberFormat('es-CO', { useGrouping: 'always' });

/** Lo que se contrató y cuánto vale, como quedó guardado. */
export function ResumenOrden({
  orden: { planNombre, sedes, subtotal, iva, total },
}: {
  readonly orden: Orden;
}) {
  return (
    <Tarjeta aria-labelledby="plan-contratado" className="space-y-4">
      <h2 id="plan-contratado" className="font-titulo text-subtitulo font-semibold">
        Plan {planNombre}
      </h2>
      <ul className="space-y-1">
        {sedes.map((sede, i) => (
          <li key={i}>
            {sedes.length > 1 ? `Sede ${i + 1}: ` : null}
            {contar(sede)}
          </li>
        ))}
      </ul>
      <dl className="space-y-1 border-t border-borde pt-3">
        <Linea nombre="Subtotal" valor={textoDinero(subtotal)} />
        <Linea
          nombre={CATALOGO_VIGENTE.ivaConfirmado ? 'IVA' : 'IVA (por confirmar)'}
          valor={textoDinero(iva)}
        />
        <Linea
          nombre="Total de un mes"
          valor={textoDinero(total)}
          className="pt-2 text-subtitulo font-semibold"
        />
      </dl>
    </Tarjeta>
  );
}

function contar({ habitaciones, modulos }: SedeContratada): string {
  const cuantas =
    habitaciones === 1 ? '1 habitación' : `${MILES.format(habitaciones)} habitaciones`;
  if (modulos.length === 0) return cuantas;
  const nombres = modulos.map((m) => (CATALOGO_VIGENTE.buscar(m)?.nombre ?? m).toLowerCase());
  return `${cuantas}, con ${LISTA.format(nombres)}`;
}

function Linea({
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
      <dd className="shrink-0 tabular-nums">{valor}</dd>
    </div>
  );
}
