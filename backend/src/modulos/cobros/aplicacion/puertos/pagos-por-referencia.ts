/** Dónde está un pago y quién lo abrió. Es lo único que se puede saber de él sin sesión. */
export interface PagoUbicado {
  readonly empresaId: string;
  readonly ordenId: string;
  readonly sedeId: string;
  readonly usuarioId: string;
}

export interface PagosPorReferencia {
  /** null: esa referencia no es de esta plataforma. */
  ubicar(referencia: string): Promise<PagoUbicado | null>;
}
export const PAGOS_POR_REFERENCIA = Symbol('PagosPorReferencia');
