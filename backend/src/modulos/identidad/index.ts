// API pública del módulo de identidad (ADR-0012). Otros módulos solo pueden importar desde aquí.
export { IdentidadModule } from './identidad.module';
// Para el canal en vivo, que no pasa por las guardas HTTP (ADR-0023).
export { AutenticarAcceso } from './aplicacion/autenticar-acceso';
export { type DatosCuenta, type ErrorCuenta, PrepararCuenta } from './aplicacion/preparar-cuenta';
export type { CuentaNueva } from './dominio/cuenta-nueva';
export { MAXIMO_CONTRASENA, MINIMO_CONTRASENA } from './dominio/contrasena';
export {
  type DatosDeCuenta,
  DIRECTORIO_CUENTAS,
  type DirectorioCuentas,
} from './aplicacion/puertos/directorio';
