// API pública de la funcionalidad "verificación" (gestionar la verificación en dos pasos, #176, y volver a confirmar quién es).
// La infraestructura se expone solo en composicion.ts, para app/.
export type { Identidad } from './dominio/verificacion';
export { MarcoIdentidad } from './presentacion/dialogo-identidad';
export { PaginaCuenta } from './presentacion/pagina-cuenta';
export { TarjetaRestablecerVerificacion } from './presentacion/tarjeta-restablecer';
