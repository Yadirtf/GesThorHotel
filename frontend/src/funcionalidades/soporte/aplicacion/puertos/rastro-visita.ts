import type { AccesoAbierto } from '../../dominio/visita';

/** Qué acceso quedó abierto en esta pestaña, para cerrarlo si se recarga. Nunca el token. */
export interface RastroVisita {
  readonly leer: () => AccesoAbierto | null;
  readonly guardar: (acceso: AccesoAbierto | null) => void;
}
