import { Link } from '@tanstack/react-router';

/** Se muestra cuando ninguna ruta coincide con la URL. */
export function PaginaNoEncontrada() {
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold text-selva-800">Página no encontrada</h1>
      <p className="text-tinta-suave">La dirección que buscas no existe o fue movida.</p>
      <Link to="/" className="font-semibold text-terracota-700 underline underline-offset-4">
        Volver al inicio
      </Link>
    </section>
  );
}
