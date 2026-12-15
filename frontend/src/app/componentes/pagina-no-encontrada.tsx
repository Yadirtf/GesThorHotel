import { Link } from '@tanstack/react-router';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Pagina } from '@/compartido/ui/pagina';

import { clasesEnlaceBoton } from './enlace-boton';

/** Se muestra cuando ninguna ruta coincide con la URL. */
export function PaginaNoEncontrada() {
  return (
    <Pagina ancho="angosta">
      <EstadoVacio
        icono="llave"
        nivel={1}
        titulo="Página no encontrada"
        descripcion="La dirección que buscas no existe o fue movida."
        accion={
          <Link to="/" className={clasesEnlaceBoton}>
            Volver al inicio
          </Link>
        }
      />
    </Pagina>
  );
}
