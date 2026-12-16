import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaRegistro } from '@/funcionalidades/registro-empresa';

import { Acceso } from '../componentes/acceso';
import { clasesEnlaceBoton } from '../componentes/enlace-boton';

function RutaRegistro() {
  return (
    <Acceso>
      <PaginaRegistro
        despuesDeRegistrar={({ correo }) => (
          <Link to="/entrar" state={{ identificador: correo }} className={clasesEnlaceBoton}>
            Entrar a mi hotel
          </Link>
        )}
      />
    </Acceso>
  );
}

export const Route = createFileRoute('/registro')({
  component: RutaRegistro,
});
