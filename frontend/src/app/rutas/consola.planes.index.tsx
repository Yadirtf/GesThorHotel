import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaPlanes } from '@/funcionalidades/consola';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { EnlaceEditarPlan, EnlaceSueltos } from '../componentes/enlaces-planes';
import { SeccionesConsola } from '../componentes/secciones-consola';
import { PantallaConsola, useHechoConsola } from '../navegacion/pantalla-consola';

function RutaPlanes() {
  const hecho = useHechoConsola();
  return (
    <PantallaConsola>
      <SeccionesConsola />
      <PaginaPlanes
        hecho={hecho}
        enlaceNuevo={
          <Link to="/consola/planes/nuevo" className={clasesEnlaceSecundario}>
            Crear un plan
          </Link>
        }
        enlaceEditar={(plan) => <EnlaceEditarPlan {...plan} />}
        enlaceSueltos={<EnlaceSueltos />}
        enlaceRevisar={
          <Link to="/consola/planes/revisar" className={clasesEnlaceBoton}>
            Revisar y publicar
          </Link>
        }
        enlaceVerlos={
          <Link to="/arma-tu-plan" className={clasesEnlaceTexto}>
            Ver lo que ven los hoteles
          </Link>
        }
      />
    </PantallaConsola>
  );
}

export const Route = createFileRoute('/consola/planes/')({
  component: RutaPlanes,
});
