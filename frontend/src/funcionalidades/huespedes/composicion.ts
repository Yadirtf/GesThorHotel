// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosHuespedes } from './aplicacion/casos-huespedes';
import { crearCamaraNavegador } from './infraestructura/camara/camara-navegador';
import { crearServicioHuespedesHttp } from './infraestructura/servicio-huespedes-http';
import { ProveedorHuespedes } from './presentacion/contexto-huespedes';

export const funcionalidad = definirFuncionalidad({
  nombre: 'huespedes',
  fabrica: ({ clienteHttp }) => ({
    ...crearCasosHuespedes(crearServicioHuespedesHttp(clienteHttp)),
    camara: crearCamaraNavegador(navigator),
  }),
  Proveedor: ProveedorHuespedes,
  menu: {
    ruta: '/huespedes',
    texto: 'Huéspedes',
    icono: 'usuario',
    grupo: 'principal',
    orden: 10,
    permiso: 'huespedes.gestionar',
    atajo: { ruta: '/huespedes', texto: 'Buscar o registrar huésped' },
  },
});
