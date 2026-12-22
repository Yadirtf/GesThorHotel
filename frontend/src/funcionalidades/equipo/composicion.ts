// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosEquipo } from './aplicacion/casos-equipo';
import { crearServicioEquipoHttp } from './infraestructura/servicio-equipo-http';
import { ProveedorEquipo } from './presentacion/contexto-equipo';

export const funcionalidad = definirFuncionalidad({
  nombre: 'equipo',
  fabrica: ({ clienteHttp }) => crearCasosEquipo(crearServicioEquipoHttp(clienteHttp)),
  Proveedor: ProveedorEquipo,
  menu: {
    ruta: '/equipo',
    texto: 'Equipo',
    icono: 'equipo',
    grupo: 'administracion',
    orden: 10,
    permiso: 'equipo.gestionar',
    atajo: { ruta: '/equipo/invitar', texto: 'Invitar a alguien' },
  },
});
