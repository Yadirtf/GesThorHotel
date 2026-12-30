import { Link } from '@tanstack/react-router';

const CLASES =
  'inline-flex min-h-11 items-center border-b-2 border-transparent font-semibold text-texto-suave hover:text-texto aria-[current=page]:border-primario aria-[current=page]:text-texto';

/** Las secciones de la consola: clientes (#112), planes (#219) e interés (#83). */
export function SeccionesConsola() {
  return (
    <nav aria-label="Consola" className="flex flex-wrap gap-x-4 border-b border-borde">
      <Link to="/consola/clientes" className={CLASES}>
        Clientes
      </Link>
      <Link to="/consola/planes" className={CLASES}>
        Planes y precios
      </Link>
      <Link to="/consola/interes" className={CLASES}>
        Interés
      </Link>
    </nav>
  );
}
