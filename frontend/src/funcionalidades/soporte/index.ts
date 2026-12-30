// API pública de la funcionalidad "soporte" (mirar un hotel para ayudarlo, #118) para las rutas y otras funcionalidades.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { MotivoFin } from './dominio/visita';
export { useSoporte, useVisita } from './presentacion/contexto-soporte';
export { DialogoSoloMirar } from './presentacion/dialogo-solo-mirar';
export { EntrarComoHotel } from './presentacion/entrar-como-hotel';
export { FranjaSoporte } from './presentacion/franja-soporte';
