import type { HTMLAttributes } from 'react';

import { cn } from './cn';

/** Contenedor con borde y fondo de superficie para agrupar contenido relacionado. */
export function Tarjeta({ className, ...resto }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn('rounded-2xl border border-borde bg-superficie p-6 shadow-sm', className)}
      {...resto}
    />
  );
}
