import { Link } from '@tanstack/react-router';

import { clasesEnlaceSecundario } from './enlace-boton';

/** Accesos de la consola (#219) que se repiten en la lista y al revisar. */
export function EnlaceEditarPlan({
  planId,
  nombre,
}: {
  readonly planId: string;
  readonly nombre: string;
}) {
  return (
    <Link
      to="/consola/planes/$planId"
      params={{ planId }}
      className={clasesEnlaceSecundario}
      aria-label={`Editar ${nombre}`}
    >
      Editar
    </Link>
  );
}

export function EnlaceSueltos() {
  return (
    <Link to="/consola/planes/aparte" className={clasesEnlaceSecundario}>
      Cambiar precios
    </Link>
  );
}
