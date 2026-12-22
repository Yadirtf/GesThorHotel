import type { ReactNode } from 'react';

import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

const FONDOS = {
  fondo: '',
  alterna: 'bg-superficie-alterna',
  superficie: 'border-y border-borde bg-superficie',
  marca: 'bg-marca text-sobre-marca',
} as const;

export interface PropiedadesSeccion {
  readonly fondo?: keyof typeof FONDOS;
  /** Destino de la navegación y nombre accesible de la sección. */
  readonly id: string;
  readonly antetitulo?: string;
  readonly titulo: string;
  readonly entrada?: string;
  /** Si toda la sección habla de algo que ya se puede usar o que está en camino. */
  readonly listo?: boolean;
  readonly children: ReactNode;
}

/** Marco común: una idea por sección, con su título, una frase y su contenido. */
export function Seccion({
  fondo = 'fondo',
  id,
  antetitulo,
  titulo,
  entrada,
  listo,
  children,
}: PropiedadesSeccion) {
  const sobreMarca = fondo === 'marca';
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      className={cn('px-4 py-10 sm:px-6 lg:py-20', FONDOS[fondo])}
    >
      <div className="mx-auto max-w-7xl space-y-6 lg:space-y-10">
        <div className="max-w-3xl space-y-3">
          {antetitulo ? (
            <p className="text-etiqueta font-semibold text-acento-texto uppercase">{antetitulo}</p>
          ) : null}
          <h2
            id={`${id}-titulo`}
            className="font-titulo text-titulo font-semibold text-balance lg:text-display"
          >
            {titulo}
          </h2>
          {entrada ? (
            <p
              className={cn(
                'text-cuerpo text-pretty lg:text-subtitulo',
                sobreMarca ? 'text-sobre-marca-suave' : 'text-texto-suave',
              )}
            >
              {entrada}
            </p>
          ) : null}
          {listo === undefined ? null : <Disponible listo={listo} />}
        </div>
        {children}
      </div>
    </section>
  );
}

/** Dice sin rodeos si algo ya se puede usar. */
export function Disponible({ listo }: { readonly listo: boolean }) {
  return listo ? (
    <InsigniaEstado tono="exito" icono="llave">
      Ya funciona
    </InsigniaEstado>
  ) : (
    <InsigniaEstado tono="neutro" icono="reloj" className="bg-superficie">
      En camino
    </InsigniaEstado>
  );
}

/** Un hueco del casillero de llaves: lleno si ya funciona, punteado si está en camino. Decorativo. */
export function Arco({
  lleno,
  className,
}: {
  readonly lleno: boolean;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid h-14 w-11 shrink-0 place-items-center rounded-t-full border-2',
        lleno ? 'border-current' : 'border-dashed border-current opacity-50',
        className,
      )}
    >
      {lleno ? <Icono nombre="llave" className="size-5" /> : null}
    </span>
  );
}
