import { type ReactNode, useId } from 'react';

import { ErrorCampo } from '@/compartido/ui/partes-campo';
import { Tarjeta } from '@/compartido/ui/tarjeta';

/** La tarjeta que pregunta por alguien: lo que falte se dice al final y lleva el foco. */
export function SeccionQuien({
  titulo,
  ayuda,
  error,
  children,
}: {
  readonly titulo: string;
  readonly ayuda?: string | undefined;
  readonly error: string | undefined;
  readonly children: ReactNode;
}) {
  const id = useId();
  return (
    <Tarjeta aria-labelledby={id}>
      <div
        role="group"
        aria-labelledby={id}
        aria-describedby={error ? `${id}-error` : undefined}
        {...(error ? { 'data-invalido': '', tabIndex: -1 } : {})}
        className="space-y-5 rounded-control"
      >
        <div className="space-y-1">
          <h2 id={id} className="font-titulo text-subtitulo font-semibold">
            {titulo}
          </h2>
          {ayuda ? <p className="text-texto-suave">{ayuda}</p> : null}
        </div>
        {children}
        {error ? <ErrorCampo id={`${id}-error`}>{error}</ErrorCampo> : null}
      </div>
    </Tarjeta>
  );
}
