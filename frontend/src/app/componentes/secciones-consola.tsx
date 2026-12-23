import { Link } from '@tanstack/react-router';

const CLASES =
  'inline-flex min-h-11 items-center border-b-2 border-transparent font-semibold text-texto-suave hover:text-texto aria-[current=page]:border-primario aria-[current=page]:text-texto';

/** Las dos secciones de la consola: planes (#219) y pruebas (#74). */
export function SeccionesConsola() {
  return (
    <nav aria-label="Consola" className="flex flex-wrap gap-x-6 border-b border-borde">
      <Link to="/consola/planes" className={CLASES}>
        Planes y precios
      </Link>
      <Link to="/consola/pruebas" className={CLASES}>
        Pruebas y regalos
      </Link>
    </nav>
  );
}
