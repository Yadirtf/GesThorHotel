// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosVerificacion } from './aplicacion/casos-verificacion';
import { crearServicioVerificacionHttp } from './infraestructura/servicio-verificacion-http';
import { ProveedorVerificacion } from './presentacion/contexto-verificacion';

export const funcionalidad = definirFuncionalidad({
  nombre: 'verificacion',
  fabrica: ({ clienteHttp }) => crearCasosVerificacion(crearServicioVerificacionHttp(clienteHttp)),
  Proveedor: ProveedorVerificacion,
});
