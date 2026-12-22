// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosDispositivos } from './aplicacion/casos-dispositivos';
import { crearServicioDispositivosHttp } from './infraestructura/servicio-dispositivos-http';
import { ProveedorDispositivos } from './presentacion/contexto-dispositivos';

// Sin entrada de menú: se llega desde Tu equipo, y solo se toca al estrenar un dispositivo.
export const funcionalidad = definirFuncionalidad({
  nombre: 'dispositivos',
  fabrica: ({ clienteHttp }) => crearCasosDispositivos(crearServicioDispositivosHttp(clienteHttp)),
  Proveedor: ProveedorDispositivos,
});
