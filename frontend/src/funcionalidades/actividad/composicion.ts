// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioActividadHttp } from './infraestructura/servicio-actividad-http';
import { ProveedorActividad } from './presentacion/contexto-actividad';

export const funcionalidad = definirFuncionalidad({
  nombre: 'actividad',
  fabrica: ({ clienteHttp }) => crearServicioActividadHttp(clienteHttp),
  Proveedor: ProveedorActividad,
  menu: {
    ruta: '/actividad',
    texto: 'Actividad',
    icono: 'reloj',
    grupo: 'administracion',
    orden: 30,
    permiso: 'auditoria.ver',
  },
});
