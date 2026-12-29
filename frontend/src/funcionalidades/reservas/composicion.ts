// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioReservasHttp } from './infraestructura/servicio-reservas-http';
import { ProveedorReservas } from './presentacion/contexto-reservas';

export const funcionalidad = definirFuncionalidad({
  nombre: 'reservas',
  fabrica: ({ clienteHttp }) => crearServicioReservasHttp(clienteHttp),
  Proveedor: ProveedorReservas,
  menu: {
    ruta: '/reservas',
    texto: 'Reservas',
    icono: 'campana',
    grupo: 'principal',
    orden: 5,
    permiso: 'reservas.gestionar',
    conPin: true,
    atajo: { ruta: '/reservas/nueva', texto: 'Crear una reserva' },
    otroAtajo: { ruta: '/reservas/recibir', texto: 'Recibir sin reserva', icono: 'llave' },
  },
});
