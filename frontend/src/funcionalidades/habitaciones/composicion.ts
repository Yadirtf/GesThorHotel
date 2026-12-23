// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosImportacion } from './aplicacion/casos-importacion';
import { crearCasosInventario } from './aplicacion/casos-inventario';
import { libroExcel } from './infraestructura/excel/libro-excel';
import { crearServicioImportacionHttp } from './infraestructura/servicio-importacion-http';
import { crearServicioInventarioHttp } from './infraestructura/servicio-inventario-http';
import { ProveedorInventario } from './presentacion/contexto-inventario';

export const funcionalidad = definirFuncionalidad({
  nombre: 'habitaciones',
  fabrica: ({ clienteHttp }) => ({
    ...crearCasosInventario(crearServicioInventarioHttp(clienteHttp)),
    importacion: crearCasosImportacion(crearServicioImportacionHttp(clienteHttp), libroExcel),
  }),
  Proveedor: ProveedorInventario,
  menu: {
    ruta: '/habitaciones',
    texto: 'Habitaciones',
    icono: 'cama',
    grupo: 'sede',
    orden: 10,
    permiso: 'habitaciones.gestionar',
  },
});
