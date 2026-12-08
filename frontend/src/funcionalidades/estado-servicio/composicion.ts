// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearConsultarEstadoServicio } from './aplicacion/consultar-estado-servicio';
import { crearRepositorioEstadoServicioHttp } from './infraestructura/repositorio-estado-servicio-http';
import { ProveedorEstadoServicio } from './presentacion/contexto-estado-servicio';

export const funcionalidad = definirFuncionalidad({
  nombre: 'estado-servicio',
  fabrica: ({ clienteHttp }) => ({
    consultarEstadoServicio: crearConsultarEstadoServicio(
      crearRepositorioEstadoServicioHttp(clienteHttp),
    ),
  }),
  Proveedor: ProveedorEstadoServicio,
});
