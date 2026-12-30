import type { Integracion } from '../../dominio/factura';

/** Quien emite las facturas del hotel ante la DIAN. Emitir, consultar y acreditar llegan con la API de CONTA (ADR-0041, #108). */
export interface ProveedorFacturacion {
  /** Sin salir a la red: se lee dentro de una transacción. */
  readonly integracion: Integracion;
}

export const PROVEEDOR_FACTURACION = Symbol('ProveedorFacturacion');
