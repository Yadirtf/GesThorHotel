// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioCierreHttp } from './infraestructura/servicio-cierre-http';
import { ProveedorCierre } from './presentacion/contexto-cierre';

export const funcionalidad = definirFuncionalidad({
  nombre: 'cierre-dia',
  fabrica: ({ clienteHttp }) => crearServicioCierreHttp(clienteHttp),
  Proveedor: ProveedorCierre,
  // Sin `conPin`: marcar que alguien no llegó no se deshace (ADR-0042).
  menu: {
    ruta: '/cierre-dia',
    texto: 'Cierre del día',
    icono: 'luna',
    grupo: 'principal',
    orden: 8,
    permiso: 'reservas.gestionar',
  },
});
