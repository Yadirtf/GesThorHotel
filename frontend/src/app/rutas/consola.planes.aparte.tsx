import { createFileRoute } from '@tanstack/react-router';

import { PaginaSueltos } from '@/funcionalidades/consola';

import {
  EnlacePlanes,
  PantallaConsola,
  useFormularioDeConsola,
} from '../navegacion/pantalla-consola';

function RutaSueltos() {
  const formulario = useFormularioDeConsola();
  return (
    <PantallaConsola>
      <PaginaSueltos enlaceVolver={<EnlacePlanes />} {...formulario} />
    </PantallaConsola>
  );
}

export const Route = createFileRoute('/consola/planes/aparte')({
  component: RutaSueltos,
});
