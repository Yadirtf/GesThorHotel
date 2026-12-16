/** Retiro de invitaciones vencidas hace tiempo (#170). */
export interface RepositorioPurgaInvitaciones {
  /**
   * Anula a lo sumo `lote` invitaciones sin aceptar que vencieron antes de `vencidasAntes`, libera su usuario y
   * deja el evento; salta las que alguien está gestionando. Devuelve cuántas retiró.
   */
  retirarVencidas(vencidasAntes: Date, lote: number): Promise<number>;
}
