import { type ReactNode, useState } from 'react';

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
    <details open={alAparecer}>
      <summary className="flex min-h-(--altura-control) cursor-pointer items-center font-semibold text-primario underline underline-offset-4">
        {resumen}
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  );
}
