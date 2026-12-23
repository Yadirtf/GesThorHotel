// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioFoliosHttp } from './infraestructura/servicio-folios-http';
import { ProveedorFolios } from './presentacion/contexto-folios';

export const funcionalidad = definirFuncionalidad({
  nombre: 'folios',
  fabrica: ({ clienteHttp }) => crearServicioFoliosHttp(clienteHttp),
  Proveedor: ProveedorFolios,
});
