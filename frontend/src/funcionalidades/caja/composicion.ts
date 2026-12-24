// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearServicioCajaHttp } from './infraestructura/servicio-caja-http';
import { ProveedorCaja } from './presentacion/contexto-caja';

export const funcionalidad = definirFuncionalidad({
  nombre: 'caja',
  fabrica: ({ clienteHttp }) => crearServicioCajaHttp(clienteHttp),
  Proveedor: ProveedorCaja,
  menu: {
    ruta: '/caja',
    texto: 'Caja',
    icono: 'caja',
    grupo: 'principal',
    orden: 7,
    permiso: 'folios.gestionar',
  },
});
