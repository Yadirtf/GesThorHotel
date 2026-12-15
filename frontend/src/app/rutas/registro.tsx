import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaRegistro } from '@/funcionalidades/registro-empresa';

import { clasesEnlaceBoton } from '../componentes/enlace-boton';

function RutaRegistro() {
  return (
    <PaginaRegistro
      despuesDeRegistrar={({ correo }) => (
        <Link to="/entrar" search={{ correo }} className={clasesEnlaceBoton}>
          Entrar a mi hotel
        </Link>
      )}
    />
  );
}

export const Route = createFileRoute('/registro')({
  component: RutaRegistro,
});
