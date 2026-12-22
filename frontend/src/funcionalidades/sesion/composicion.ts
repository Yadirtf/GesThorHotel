// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosSesion } from './aplicacion/casos-sesion';
import { crearPestanasLocales } from './infraestructura/pestanas-locales';
import { crearServicioSesionHttp } from './infraestructura/servicio-sesion-http';
import { ProveedorSesion } from './presentacion/contexto-sesion';

export const funcionalidad = definirFuncionalidad({
  nombre: 'sesion',
  fabrica: ({ clienteHttp, tokenAcceso, retoHumano }) => {
    const pestanas = crearPestanasLocales();
    return {
      casos: crearCasosSesion(crearServicioSesionHttp(clienteHttp, tokenAcceso), pestanas),
      retoHumano,
      pestanas,
    };
  },
  Proveedor: ProveedorSesion,
});
