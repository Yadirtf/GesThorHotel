import { Link } from '@tanstack/react-router';

const CLASES =
  'inline-flex min-h-(--altura-control) items-center border-b-2 border-transparent font-semibold text-texto-suave hover:text-texto aria-[current=page]:border-primario aria-[current=page]:text-texto';

/** Los dos informes de la sede (#110). Cada uno ofrece otras fechas: al pasar no se llevan. */
export function SeccionesInformes() {
  return (
    <nav aria-label="Informes" className="flex flex-wrap gap-x-6 border-b border-borde">
      <Link to="/informes" activeOptions={{ exact: true, includeSearch: false }} className={CLASES}>
        Ocupación
      </Link>
      <Link to="/informes/caja" activeOptions={{ includeSearch: false }} className={CLASES}>
        Caja
      </Link>
    </nav>
  );
}
