/** Fuente de la hora actual. Se inyecta para que las pruebas controlen el tiempo. */
export interface Reloj {
  ahora(): Date;
}

export const RELOJ = Symbol('Reloj');
