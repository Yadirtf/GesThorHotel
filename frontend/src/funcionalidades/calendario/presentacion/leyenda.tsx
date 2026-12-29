import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';

import { SITUACIONES, type Situacion } from '../dominio/situacion';
import { APARTADA, ASPECTO, DEJADA, NO_SE_VENDE } from './textos-calendario';

const ASPECTOS = { ...ASPECTO, apartada: APARTADA, dejada: DEJADA } as const;

export function MarcaSituacion({
  situacion,
}: {
  readonly situacion: Situacion | 'apartada' | 'dejada';
}) {
  const { texto, icono, clases } = ASPECTOS[situacion];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-control border px-2 py-0.5 text-detalle font-medium',
        clases,
      )}
    >
      <Icono nombre={icono} className="size-4" />
      {texto}
    </span>
  );
}

/** Qué quiere decir cada marca de la cuadrícula, y qué se puede tocar. */
export const Leyenda = () => (
  <div className="space-y-2">
    <ul aria-label="Qué significa cada marca" className="flex flex-wrap gap-2">
      {([...SITUACIONES, 'dejada', 'apartada'] as const).map((situacion) => (
        <li key={situacion}>
          <MarcaSituacion situacion={situacion} />
        </li>
      ))}
      <li className="inline-flex items-center gap-1.5 text-detalle font-medium text-texto-suave">
        <span
          aria-hidden
          className={cn('h-5 w-8 rounded-control border border-borde', NO_SE_VENDE)}
        />
        No se vende
      </li>
    </ul>
    <p className="text-detalle text-texto-suave">
      Toca un espacio libre para reservar esa noche, o lo ocupado para verlo.{' '}
      <span className="hidden pointer-fine:inline">
        Arrastra una reserva para pasarla de habitación o de días, o tira de un borde para
        alargarla.
      </span>
    </p>
  </div>
);
