/** Limpieza de lo que ya no sirve en las tablas de acceso (#153). Cada método borra un lote y dice cuántos. */
export interface RepositorioPurga {
  /** Frenos sin bloqueo vigente cuyo último fallo o fin de bloqueo es anterior a `olvidadosAntes`. */
  frenos(olvidadosAntes: Date, lote: number): Promise<number>;
  /** Topes por correo cuyo último intento es anterior a `olvidadosAntes`. */
  topes(olvidadosAntes: Date, lote: number): Promise<number>;
  /** Sesiones vencidas o revocadas hace más de 30 días, con sus refresh usados. */
  sesiones(lote: number): Promise<number>;
  /** Invitaciones sin aceptar vencidas hace más de 30 días: quedan anuladas y su usuario libre (#170). */
  invitaciones(lote: number): Promise<number>;
}
