// API pública de la funcionalidad "sesión" para las rutas y otras funcionalidades.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { Perfil } from './dominio/sesion';
export { useSesion, type Sesion } from './presentacion/contexto-sesion';
export { MenuCuenta } from './presentacion/menu-cuenta';
export { PaginaEntrar } from './presentacion/pagina-entrar';
export { RetoEntrada } from './presentacion/reto-entrada';
export { useRetoEntrada } from './presentacion/use-reto-entrada';
