// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioInformesHttp } from './infraestructura/servicio-informes-http';
import { ProveedorInformes } from './presentacion/contexto-informes';

export const funcionalidad = definirFuncionalidad({
  nombre: 'informes',
  fabrica: ({ clienteHttp }) => crearServicioInformesHttp(clienteHttp),
  Proveedor: ProveedorInformes,
  // Sin `conPin`: es cuánto vende el hotel.
  menu: {
    ruta: '/informes',
    texto: 'Informes',
    icono: 'grafica',
    grupo: 'administracion',
    orden: 17,
    permiso: 'informes.ver',
    atajo: { ruta: '/informes', texto: 'Ver cómo va el mes' },
  },
});
