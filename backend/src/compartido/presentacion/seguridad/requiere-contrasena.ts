import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../filtros/excepcion-publica';

/** Una sesión de PIN no alcanza para esto (#66): la app ofrece escribir la contraseña. */
export const requiereContrasena = (): ExcepcionPublica =>
  new ExcepcionPublica(HttpStatus.FORBIDDEN, 'Para hacer esto, escribe tu contraseña', {
    codigo: 'cuenta.requiere_contrasena',
  });
