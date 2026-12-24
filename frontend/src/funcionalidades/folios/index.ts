// API pública de la funcionalidad "folios": la cuenta de cada reserva (#86).
// La infraestructura se expone solo en composicion.ts, para app/.
export { PaginaCuenta } from './presentacion/pagina-cuenta';
export type { SinAnticipo } from './dominio/garantia';
export { porPedir } from './dominio/garantia';
export { ListaSinAnticipo } from './presentacion/lista-sin-anticipo';
export { useSinAnticipo } from './presentacion/use-sin-anticipo';
