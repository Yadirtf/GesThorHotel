// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosConsola } from './aplicacion/casos-consola';
import { crearServicioOfertaHttp } from './infraestructura/servicio-oferta-http';
import { ProveedorConsola } from './presentacion/contexto-consola';

/** Sin entrada en el menú: no es del hotel. Se llega por «Consola», que solo ve quien administra GesThorHotel. */
export const funcionalidad = definirFuncionalidad({
  nombre: 'consola',
  fabrica: ({ clienteHttp }) => crearCasosConsola(crearServicioOfertaHttp(clienteHttp)),
  Proveedor: ProveedorConsola,
});
