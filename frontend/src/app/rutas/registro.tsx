import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaRegistro } from '@/funcionalidades/registro-empresa';

function RutaRegistro() {
  return (
    <PaginaRegistro
      despuesDeRegistrar={
        // Cuando exista el inicio de sesión (#59), aquí va "Entrar" con el correo ya escrito.
        <p className="text-texto-suave">
          El inicio de sesión se habilita muy pronto desde la página principal.{' '}
          <Link to="/" className="font-semibold text-primario underline underline-offset-4">
            Volver al inicio
          </Link>
        </p>
      }
    />
  );
}

export const Route = createFileRoute('/registro')({
  component: RutaRegistro,
});
