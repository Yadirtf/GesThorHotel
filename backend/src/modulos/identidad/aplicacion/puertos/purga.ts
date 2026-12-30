/** Limpieza de lo que ya no sirve en las tablas de acceso (#153). Cada método borra un lote y dice cuántos. */
export interface RepositorioPurga {
  /** Frenos sin bloqueo vigente cuyo último fallo o fin de bloqueo es anterior a `olvidadosAntes`. */
  frenos(olvidadosAntes: Date, lote: number): Promise<number>;
  /** Topes por correo cuyo último intento es anterior a `olvidadosAntes`. */
  topes(olvidadosAntes: Date, lote: number): Promise<number>;
  /** Accesos de soporte que terminaron sin que nadie los cerrara (#118): anota su fin en el hotel. */
  soportes(lote: number): Promise<number>;
  /** Sesiones vencidas o revocadas hace más de 30 días, con sus refresh usados. */
  sesiones(lote: number): Promise<number>;
  /** Desafíos del segundo factor ya vencidos (#62): no sirven para nada. */
  desafios(lote: number): Promise<number>;
}
