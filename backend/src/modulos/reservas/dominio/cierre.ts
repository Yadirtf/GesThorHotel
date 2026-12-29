/** El check-out de una reserva (#102). `salida` ya es la fecha en que se va. */
export interface Cierre {
  readonly salidaId: string;
  readonly registradaEn: Date;
}
