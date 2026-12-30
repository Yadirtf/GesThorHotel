import type { ProveedorFacturacion } from '../aplicacion/puertos/proveedor-facturacion';

/** Mientras CONTA no publique su API: ni guarda ni envía nada, y el check-out no espera a nadie (#107). */
export const FACTURACION_PENDIENTE: ProveedorFacturacion = { integracion: 'pendiente' };
