// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosCompanias } from './aplicacion/casos-companias';
import { crearServicioCompaniasHttp } from './infraestructura/servicio-companias-http';
import { ProveedorCompanias } from './presentacion/contexto-companias';

export const funcionalidad = definirFuncionalidad({
  nombre: 'companias',
  fabrica: ({ clienteHttp }) => crearCasosCompanias(crearServicioCompaniasHttp(clienteHttp)),
  Proveedor: ProveedorCompanias,
  menu: {
    ruta: '/empresas',
    texto: 'Empresas',
    icono: 'maletin',
    grupo: 'administracion',
    orden: 15,
    permiso: 'companias.gestionar',
    // El contador no las maneja, pero ve lo que deben (#101).
    tambienCon: {
      permiso: 'cartera.ver',
      atajo: { ruta: '/empresas', texto: 'Ver qué empresas te deben' },
    },
  },
});
