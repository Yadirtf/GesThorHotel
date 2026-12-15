/**
 * Falla técnica reintentable: la instancia no tiene capacidad ahora mismo (p. ej. demasiados cálculos de
 * Argon2 a la vez). FiltroErrores la convierte en 503 con Retry-After; el cliente solo debe reintentar.
 */
export class ServicioSaturado extends Error {
  override readonly name = 'ServicioSaturado';

  constructor(readonly segundosReintento: number) {
    super('Servicio saturado');
  }
}
