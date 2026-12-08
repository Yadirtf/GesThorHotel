import type { ReactNode } from 'react';

import { cn } from './cn';
import { estilosTono, type Tono } from './tonos';

export interface PropiedadesAviso {
  readonly tono: Exclude<Tono, 'neutro'>;
  readonly titulo: string;
  readonly children?: ReactNode;
  readonly className?: string;
}

/**
 * Mensaje destacado. Peligro y advertencia usan role="alert" (el lector de pantalla
 * los anuncia de inmediato); éxito e información, role="status" (sin interrumpir).
 */
export function Aviso({ tono, titulo, children, className }: PropiedadesAviso) {
  const { clases, simbolo } = estilosTono[tono];
  const urgente = tono === 'peligro' || tono === 'advertencia';
  return (
    <div
      role={urgente ? 'alert' : 'status'}
      className={cn(
        'flex gap-3 rounded-xl p-4 ring-1 ring-current/25 ring-inset',
        clases,
        className,
      )}
    >
      <span aria-hidden="true" className="leading-6">
        {simbolo}
      </span>
      <div className="space-y-1">
        <p className="font-semibold">{titulo}</p>
        {children ? <div className="text-texto">{children}</div> : null}
      </div>
    </div>
  );
}
