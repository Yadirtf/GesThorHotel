// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosSedes } from './aplicacion/casos-sedes';
import { crearServicioSedesHttp } from './infraestructura/servicio-sedes-http';
import { ProveedorSedes } from './presentacion/contexto-sedes';

export const funcionalidad = definirFuncionalidad({
  nombre: 'sedes',
  fabrica: ({ clienteHttp }) => crearCasosSedes(crearServicioSedesHttp(clienteHttp)),
  Proveedor: ProveedorSedes,
  menu: {
    ruta: '/sedes',
    texto: 'Sedes',
    icono: 'sede',
    grupo: 'administracion',
    orden: 20,
    permiso: 'sedes.gestionar',
  },
});
