import { Link } from '@tanstack/react-router';

/** Se muestra cuando ninguna ruta coincide con la URL. */
export function PaginaNoEncontrada() {
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold text-primario">Página no encontrada</h1>
      <p className="text-texto-suave">La dirección que buscas no existe o fue movida.</p>
      <Link to="/" className="font-semibold text-enlace underline underline-offset-4">
        Volver al inicio
      </Link>
    </section>
  );
}
