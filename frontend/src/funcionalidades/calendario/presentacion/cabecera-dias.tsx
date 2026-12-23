import type { Fecha } from '@gesthor/dominio';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { cn } from '@/compartido/ui/cn';

import { COLUMNAS_FILA } from './fila-habitacion';
import { diaCorto, numeroDelDia } from './textos-calendario';

/** Los días, siempre a la vista al bajar por las habitaciones. */
export function CabeceraDias({
  dias,
  hoy,
}: {
  readonly dias: readonly Fecha[];
  readonly hoy: Fecha;
}) {
  return (
    <div
      role="row"
      className={cn(
        COLUMNAS_FILA,
        'sticky top-(--alto-barra) z-10 rounded-t-tarjeta border-b border-borde-control bg-superficie',
      )}
    >
      <div role="columnheader" className="self-end p-3 text-detalle text-texto-suave">
        Habitación
      </div>
      <div role="none" className={cn('grid', dias.length === 7 ? 'grid-cols-7' : 'grid-cols-14')}>
        {dias.map((dia) => (
          <div
            key={dia}
            role="columnheader"
            aria-label={dia === hoy ? `Hoy, ${textoDiaSemana(dia, hoy)}` : textoDiaSemana(dia, hoy)}
            className="flex flex-col items-center gap-0.5 py-2 text-detalle text-texto-suave"
          >
            {dia === hoy ? <strong className="text-primario">Hoy</strong> : diaCorto(dia)}
            <span
              className={cn(
                'grid size-8 place-items-center rounded-full font-semibold text-texto tabular-nums',
                dia === hoy && 'bg-primario text-sobre-primario',
              )}
            >
              {numeroDelDia(dia)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
