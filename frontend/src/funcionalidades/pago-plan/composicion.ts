// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioPagoHttp } from './infraestructura/servicio-pago-http';
import { ProveedorPago } from './presentacion/contexto-pago';

/** A pagar se llega desde el armador de plan; en el menú está lo ya contratado. */
export const funcionalidad = definirFuncionalidad({
  nombre: 'pago-plan',
  fabrica: ({ clienteHttp }) => crearServicioPagoHttp(clienteHttp, globalThis.window),
  Proveedor: ProveedorPago,
  menu: {
    ruta: '/mi-plan',
    texto: 'Mi plan',
    icono: 'tarjeta',
    grupo: 'administracion',
    orden: 40,
    permiso: 'suscripcion.ver',
  },
});
