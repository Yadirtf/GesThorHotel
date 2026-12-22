// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosPin } from './aplicacion/casos-pin';
import { crearServicioPinHttp } from './infraestructura/servicio-pin-http';
import { ProveedorPin } from './presentacion/contexto-pin';

// Sin entrada de menú: vive en Tu cuenta.
export const funcionalidad = definirFuncionalidad({
  nombre: 'pin',
  fabrica: ({ clienteHttp }) => crearCasosPin(crearServicioPinHttp(clienteHttp)),
  Proveedor: ProveedorPin,
});
