// API pública de la funcionalidad "sesión" para las rutas y otras funcionalidades.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { Perfil } from './dominio/sesion';
export { useSesion, type Sesion } from './presentacion/contexto-sesion';
export { AvisoInactividad } from './presentacion/aviso-inactividad';
export { AvisoSalida, MenuCuenta } from './presentacion/menu-cuenta';
export { useSalida, type Salida } from './presentacion/use-salida';
export { ConContrasena } from './presentacion/con-contrasena';
export { PaginaEntrar } from './presentacion/pagina-entrar';
export { RetoEntrada } from './presentacion/reto-entrada';
export { useRetoEntrada } from './presentacion/use-reto-entrada';
// Piezas del segundo paso que reutiliza Tu cuenta (#176).
export {
  codigoAppLimpio,
  validarCodigoApp,
  validarCodigoRecuperacion,
} from './dominio/codigo-verificacion';
export { ConectarApp, InstalarApp } from './presentacion/conectar-app';
export { PasoCodigosRecuperacion } from './presentacion/paso-codigos-recuperacion';
export { enfocarCodigo, useCampoCodigo } from './presentacion/use-campo-codigo';
export { useEnfocarTitulo } from './presentacion/use-enfocar-titulo';
