import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaRegistro } from '@/funcionalidades/registro-empresa';

import { Acceso } from '../componentes/acceso';
import { clasesEnlaceBoton } from '../componentes/enlace-boton';
import { PlanGuardado } from '../navegacion/plan-guardado';
import { leerVolver } from '../navegacion/volver';

function RutaRegistro() {
  const { volver } = Route.useSearch();
  return (
    <Acceso>
      <PlanGuardado volver={volver} />
      <PaginaRegistro
        despuesDeRegistrar={({ correo }) => (
          <Link
            to="/entrar"
            search={volver ? { volver } : {}}
            state={{ identificador: correo }}
            className={clasesEnlaceBoton}
          >
            Entrar a mi hotel
          </Link>
        )}
      />
    </Acceso>
  );
}

export const Route = createFileRoute('/registro')({
  validateSearch: leerVolver,
  component: RutaRegistro,
});
