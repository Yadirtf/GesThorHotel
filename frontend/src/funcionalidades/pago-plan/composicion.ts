// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioPagoHttp } from './infraestructura/servicio-pago-http';
import { ProveedorPago } from './presentacion/contexto-pago';

/** Sin entrada en el menú: se llega desde el armador de plan. */
export const funcionalidad = definirFuncionalidad({
  nombre: 'pago-plan',
  fabrica: ({ clienteHttp }) => crearServicioPagoHttp(clienteHttp, globalThis.window),
  Proveedor: ProveedorPago,
});
