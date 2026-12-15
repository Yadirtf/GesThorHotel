import type { ReactNode } from 'react';

import { cn } from './cn';
import { Icono } from './iconos';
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
  const { clases, icono } = estilosTono[tono];
  const urgente = tono === 'peligro' || tono === 'advertencia';
  return (
    <div
      role={urgente ? 'alert' : 'status'}
      className={cn(
        'flex animate-aparecer gap-3 rounded-tarjeta p-4 ring-1 ring-current/20 ring-inset',
        clases,
        className,
      )}
    >
      <Icono nombre={icono} className="mt-0.5" />
      <div className="space-y-1">
        <p className="leading-6 font-semibold">{titulo}</p>
        {children ? <div className="text-texto">{children}</div> : null}
      </div>
    </div>
  );
}
