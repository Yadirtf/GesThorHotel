import { createFileRoute } from '@tanstack/react-router';

import { PaginaPruebas } from '@/funcionalidades/cortesias';

import { SeccionesConsola } from '../componentes/secciones-consola';
import { PantallaConsola } from '../navegacion/pantalla-consola';
import { usePendientes } from '../navegacion/pendientes';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RutaPruebas() {
  const alPendiente = useSalidaConAviso('No has dado el módulo. ¿Dejarlo sin terminar?');
  const { confirmar } = usePendientes();
  return (
    <PantallaConsola>
      <SeccionesConsola />
      <PaginaPruebas alPendiente={alPendiente} puedeSeguir={confirmar} />
    </PantallaConsola>
  );
}

export const Route = createFileRoute('/consola/pruebas')({
  component: RutaPruebas,
});
