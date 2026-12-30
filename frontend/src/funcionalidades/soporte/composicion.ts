// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearRastroVisitaLocal } from './infraestructura/rastro-visita-local';
import { crearServicioSoporteHttp } from './infraestructura/servicio-soporte-http';
import { ProveedorSoporte } from './presentacion/contexto-soporte';

/** Sin entrada en el menú: se entra desde la ficha de un cliente, en la consola. */
export const funcionalidad = definirFuncionalidad({
  nombre: 'soporte',
  fabrica: ({ clienteHttp, visita }) => ({
    servicio: crearServicioSoporteHttp(clienteHttp),
    rastro: crearRastroVisitaLocal(),
    canal: visita,
  }),
  Proveedor: ProveedorSoporte,
});
