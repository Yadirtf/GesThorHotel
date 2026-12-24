/** Una forma de cobrar la misma noche (#79). Sin plan se cobra la tarifa normal. */
export interface PlanDeReserva {
  readonly nombre: string;
  /** Cancelar cuesta desde que se reserva, aunque se avise con tiempo. */
  readonly noReembolsable: boolean;
}
export interface PlanOfrecido extends PlanDeReserva {
  readonly planId: string;
  /** Solo para la empresa por la que viene (#92). */
  readonly convenio: boolean;
}

/** «Con desayuno · No reembolsable»; si el nombre ya lo dice, no se repite. */
export const textoPlan = ({ nombre, noReembolsable }: PlanDeReserva): string =>
  noReembolsable && !/no reembolsable/i.test(nombre) ? `${nombre} · No reembolsable` : nombre;
