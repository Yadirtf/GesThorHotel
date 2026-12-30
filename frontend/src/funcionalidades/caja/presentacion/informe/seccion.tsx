import type { ReactNode } from 'react';

export function Seccion({
  id,
  titulo,
  descripcion,
  children,
}: {
  readonly id: string;
  readonly titulo: string;
  readonly descripcion?: string;
  readonly children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <div className="space-y-1">
        <h2 id={id} className="font-titulo text-subtitulo font-semibold">
          {titulo}
        </h2>
        {descripcion ? <p className="text-pretty text-texto-suave">{descripcion}</p> : null}
      </div>
      {children}
    </section>
  );
}
