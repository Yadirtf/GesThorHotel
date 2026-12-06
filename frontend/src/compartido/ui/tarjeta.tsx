import type { HTMLAttributes } from 'react';

import { cn } from './cn';

/** Contenedor con borde y fondo claro para agrupar contenido relacionado. */
export function Tarjeta({ className, ...resto }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn('rounded-2xl border border-arena-200 bg-white p-6 shadow-sm', className)}
      {...resto}
    />
  );
}
