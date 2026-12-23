import { createFileRoute } from '@tanstack/react-router';

import { PaginaInteres } from '@/funcionalidades/conversion';

import { SeccionesConsola } from '../componentes/secciones-consola';
import { PantallaConsola } from '../navegacion/pantalla-consola';

export const Route = createFileRoute('/consola/interes')({
  component: () => (
    <PantallaConsola>
      <SeccionesConsola />
      <PaginaInteres />
    </PantallaConsola>
  ),
});
