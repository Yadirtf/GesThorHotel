// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosConversion } from './aplicacion/casos-conversion';
import { crearPasosContados } from './infraestructura/pasos-contados-local';
import { crearServicioConversionHttp } from './infraestructura/servicio-conversion-http';
import { ProveedorConversion } from './presentacion/contexto-conversion';

/** Sin entrada en el menú: se llega por la consola, que solo ve quien administra GesThorHotel. */
export const funcionalidad = definirFuncionalidad({
  nombre: 'conversion',
  fabrica: ({ clienteHttp }) =>
    crearCasosConversion(crearServicioConversionHttp(clienteHttp), crearPasosContados()),
  Proveedor: ProveedorConversion,
});
