import { type ReactNode, useState } from 'react';

import { Icono } from './iconos';

/** Lo que casi nadie necesita, a un toque. */
export function Plegable({
  resumen,
  yaAbierto = false,
  children,
}: {
  readonly resumen: string;
  /** Trae algo escrito: no se esconde. */
  readonly yaAbierto?: boolean;
  readonly children: ReactNode;
}) {
  // Solo al aparecer: después lo abre y lo cierra la persona.
  const [alAparecer] = useState(yaAbierto);
  return (
    <details open={alAparecer} className="group">
      <summary className="flex min-h-(--altura-control) cursor-pointer list-none items-center gap-2 font-semibold text-primario [&::-webkit-details-marker]:hidden">
        <span className="underline underline-offset-4">{resumen}</span>
        <Icono nombre="abajo" className="group-open:rotate-180 motion-safe:transition-transform" />
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  );
}
