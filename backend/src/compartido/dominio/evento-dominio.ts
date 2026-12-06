/** Hecho del negocio que ya ocurrió. Viaja entre módulos por el outbox transaccional. */
export interface EventoDominio<TCarga = unknown> {
  readonly tipo: string;
  readonly ocurridoEn: Date;
  readonly empresaId: string;
  readonly carga: TCarga;
}
