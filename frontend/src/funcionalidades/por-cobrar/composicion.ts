// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioPorCobrarHttp } from './infraestructura/servicio-por-cobrar-http';
import { ProveedorPorCobrar } from './presentacion/contexto-por-cobrar';

export const funcionalidad = definirFuncionalidad({
  nombre: 'por-cobrar',
  fabrica: ({ clienteHttp }) => crearServicioPorCobrarHttp(clienteHttp),
  Proveedor: ProveedorPorCobrar,
});
