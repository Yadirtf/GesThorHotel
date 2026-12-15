import type { ReactNode } from 'react';

import { cn } from './cn';
import { Icono, type NombreIcono } from './iconos';

export interface PropiedadesEstadoVacio {
  readonly icono: NombreIcono;
  readonly titulo: string;
  /** Qué verá aquí y por qué aún no hay nada. */
  readonly descripcion: ReactNode;
  /** La primera acción que llena la pantalla (p. ej. "Crear la primera habitación"). */
  readonly accion?: ReactNode;
  /** Nivel del título: 1 si el estado vacío es toda la página, 2 (por defecto) si es una sección. */
  readonly nivel?: 1 | 2 | 3;
  readonly className?: string;
}

/** Pantalla o lista sin datos: nunca un hueco en blanco, siempre una invitación a la primera acción. */
export function EstadoVacio({
  icono,
  titulo,
  descripcion,
  accion,
  nivel = 2,
  className,
}: PropiedadesEstadoVacio) {
  const Titulo = `h${String(nivel)}` as 'h1' | 'h2' | 'h3';
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-4 rounded-tarjeta border border-dashed border-borde px-6 py-12 text-center',
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-full bg-superficie-alterna text-primario">
        <Icono nombre={icono} className="size-6" />
      </span>
      <div className="max-w-sm space-y-1.5">
        <Titulo className="font-titulo text-subtitulo font-semibold text-texto">{titulo}</Titulo>
        <div className="text-texto-suave">{descripcion}</div>
      </div>
      {accion}
    </div>
  );
}
