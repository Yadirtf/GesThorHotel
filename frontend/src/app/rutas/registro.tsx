import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaRegistro } from '@/funcionalidades/registro-empresa';

function RutaRegistro() {
  return (
    <PaginaRegistro
      despuesDeRegistrar={
        <Link to="/" className="font-semibold text-primario underline underline-offset-4">
          Volver al inicio
        </Link>
      }
    />
  );
}

export const Route = createFileRoute('/registro')({
  component: RutaRegistro,
});
