// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioCortesiasHttp } from './infraestructura/servicio-cortesias-http';
import { ProveedorCortesias } from './presentacion/contexto-cortesias';

/** Sin entrada en el menú: se dan desde la consola y el hotel solo ve el aviso en Inicio. */
export const funcionalidad = definirFuncionalidad({
  nombre: 'cortesias',
  fabrica: ({ clienteHttp }) => crearServicioCortesiasHttp(clienteHttp),
  Proveedor: ProveedorCortesias,
});
