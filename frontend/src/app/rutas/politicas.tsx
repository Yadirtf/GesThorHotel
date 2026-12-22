import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaPoliticas } from '@/funcionalidades/politicas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RutaPoliticas() {
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaTrabajo volver="/politicas" ancho="angosta">
      {({ sede }) => (
        <PaginaPoliticas
          key={sede.sedeId}
          sede={sede}
          alPendiente={alPendiente}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/politicas')({
  component: RutaPoliticas,
});
