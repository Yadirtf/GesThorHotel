// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearLectorOfertaHttp } from './infraestructura/lector-oferta-http';
import { ProveedorArmador } from './presentacion/contexto-armador';

export const funcionalidad = definirFuncionalidad({
  nombre: 'armador-plan',
  fabrica: ({ clienteHttp }) => crearLectorOfertaHttp(clienteHttp),
  Proveedor: ProveedorArmador,
});
