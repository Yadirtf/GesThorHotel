import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import type { SesionDePeticion } from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import type { Solicitante } from '../../../compartido/aplicacion/acceso/contexto-de-peticion';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Quién pide, con lo que dejaron las guardas de sesión y de autorización. */
export const solicitante = (sesion: SesionDePeticion, acceso: AccesoDePeticion): Solicitante => ({
  cuentaId: sesion.cuentaId,
  empresaId: sesion.empresaId,
  acceso,
});

/** Un id de la ruta que no es uuid no puede existir: el mismo 404 que uno ajeno, sin llegar a la base. */
export function idDeRuta(valor: string, inexistente: () => Error): string {
  if (!UUID.test(valor)) throw inexistente();
  return valor.toLowerCase();
}
