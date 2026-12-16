// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosInvitacion } from './aplicacion/casos-invitacion';
import { crearServicioInvitacionHttp } from './infraestructura/servicio-invitacion-http';
import { ProveedorInvitacion } from './presentacion/contexto-invitacion';

export const funcionalidad = definirFuncionalidad({
  nombre: 'invitacion',
  fabrica: ({ clienteHttp }) => crearCasosInvitacion(crearServicioInvitacionHttp(clienteHttp)),
  Proveedor: ProveedorInvitacion,
});
