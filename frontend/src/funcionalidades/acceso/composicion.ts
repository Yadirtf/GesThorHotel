// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosAcceso } from './aplicacion/casos-acceso';
import { crearServicioAccesoHttp } from './infraestructura/servicio-acceso-http';
import { ProveedorAcceso } from './presentacion/contexto-acceso';

export const funcionalidad = definirFuncionalidad({
  nombre: 'acceso',
  fabrica: ({ clienteHttp, sedeActiva }) =>
    crearCasosAcceso(crearServicioAccesoHttp(clienteHttp), sedeActiva),
  Proveedor: ProveedorAcceso,
});
