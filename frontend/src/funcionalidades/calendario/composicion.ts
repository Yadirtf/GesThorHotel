// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioCalendarioHttp } from './infraestructura/servicio-calendario-http';
import { ProveedorCalendario } from './presentacion/contexto-calendario';

export const funcionalidad = definirFuncionalidad({
  nombre: 'calendario',
  fabrica: ({ clienteHttp }) => crearServicioCalendarioHttp(clienteHttp),
  Proveedor: ProveedorCalendario,
  menu: {
    ruta: '/calendario',
    texto: 'Calendario',
    icono: 'calendario',
    grupo: 'principal',
    orden: 3,
    permiso: 'reservas.gestionar',
    conPin: true,
  },
});
