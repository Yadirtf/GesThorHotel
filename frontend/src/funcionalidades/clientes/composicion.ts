// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioClientesHttp } from './infraestructura/servicio-clientes-http';
import { ProveedorClientes } from './presentacion/contexto-clientes';

/** Sin entrada en el menú del hotel: se llega por «Consola», que solo ve quien administra GesThorHotel. */
export const funcionalidad = definirFuncionalidad({
  nombre: 'clientes',
  fabrica: ({ clienteHttp }) => crearServicioClientesHttp(clienteHttp),
  Proveedor: ProveedorClientes,
});
