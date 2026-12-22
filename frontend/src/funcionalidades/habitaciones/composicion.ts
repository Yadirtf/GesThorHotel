// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosInventario } from './aplicacion/casos-inventario';
import { crearServicioInventarioHttp } from './infraestructura/servicio-inventario-http';
import { ProveedorInventario } from './presentacion/contexto-inventario';

export const funcionalidad = definirFuncionalidad({
  nombre: 'habitaciones',
  fabrica: ({ clienteHttp }) => crearCasosInventario(crearServicioInventarioHttp(clienteHttp)),
  Proveedor: ProveedorInventario,
  menu: {
    ruta: '/habitaciones',
    texto: 'Habitaciones',
    icono: 'cama',
    grupo: 'sede',
    orden: 10,
    permiso: 'habitaciones.gestionar',
    atajo: { ruta: '/habitaciones/agregar', texto: 'Agregar habitaciones' },
  },
});
