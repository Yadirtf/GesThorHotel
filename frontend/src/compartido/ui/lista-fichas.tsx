import type { ReactNode } from 'react';

import { cn } from './cn';

export interface PropiedadesListaFichas {
  /** Nombre de la lista para el lector de pantalla (p. ej. «Personas del equipo»). */
  readonly etiqueta: string;
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Lista de fichas: una tarjeta por fila. Para listas cortas de personas o cosas que se leen de un vistazo en
 * el celular; una tabla obliga a deslizar de lado para ver la acción.
 */
export function ListaFichas({ etiqueta, children, className }: PropiedadesListaFichas) {
  return (
    <ul aria-label={etiqueta} className={cn('grid grid-cols-1 gap-3', className)}>
      {children}
    </ul>
  );
}

export interface PropiedadesFicha {
  readonly titulo: ReactNode;
  /** Insignias junto al título (Dueño, Tú, Inactivo). */
  readonly insignias?: ReactNode;
  /** Líneas secundarias: correo, sedes y roles, vencimiento. */
  readonly detalles?: readonly ReactNode[];
  /** Acción de la fila, a la derecha en escritorio y abajo en el celular. */
  readonly accion?: ReactNode;
  /** La acción siempre abajo: para fichas en columnas, donde al lado no le deja sitio al texto. */
  readonly accionDebajo?: boolean;
  /** Atenúa la ficha (p. ej. alguien dado de baja) sin ocultar su texto. */
  readonly atenuada?: boolean;
}

export function Ficha({
  titulo,
  insignias,
  detalles = [],
  accion,
  accionDebajo = false,
  atenuada = false,
}: PropiedadesFicha) {
  return (
    <li
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-(--relleno-tarjeta) shadow-reposo',
        !accionDebajo && 'sm:flex-row sm:items-center sm:justify-between',
        atenuada && 'bg-superficie-alterna',
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={cn('font-semibold text-texto', atenuada && 'text-texto-suave')}>{titulo}</p>
          {insignias}
        </div>
        {detalles.map((detalle, indice) => (
          // Las líneas son fijas por ficha: el índice no cambia entre renders.
          <p key={indice} className="break-words text-texto-suave">
            {detalle}
          </p>
        ))}
      </div>
      {accion ? <div className="flex shrink-0 flex-wrap gap-2">{accion}</div> : null}
    </li>
  );
}
