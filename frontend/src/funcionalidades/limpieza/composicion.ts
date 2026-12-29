// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosLimpieza } from './aplicacion/casos-limpieza';
import { crearAlmacenListaIndexedDb } from './infraestructura/almacen-lista-indexeddb';
import { crearAlmacenMarcasIndexedDb } from './infraestructura/almacen-marcas-indexeddb';
import { crearCelularNavegador } from './infraestructura/celular-navegador';
import { crearServicioLimpiezaHttp } from './infraestructura/servicio-limpieza-http';
import { crearServicioRepartoHttp } from './infraestructura/servicio-reparto-http';
import { ProveedorLimpieza } from './presentacion/contexto-limpieza';

export const funcionalidad = definirFuncionalidad({
  nombre: 'limpieza',
  fabrica: ({ clienteHttp, sedeActiva }) =>
    crearCasosLimpieza(
      crearServicioLimpiezaHttp(clienteHttp),
      crearServicioRepartoHttp(clienteHttp),
      {
        marcas: crearAlmacenMarcasIndexedDb(),
        lista: crearAlmacenListaIndexedDb(),
        celular: crearCelularNavegador(),
      },
      // La sede cambia al instante y la pantalla se entera después: se mira justo antes de enviar.
      ({ miembroId, sedeId }) => sedeActiva.activaDe(miembroId) === sedeId,
    ),
  Proveedor: ProveedorLimpieza,
  menu: {
    ruta: '/limpieza',
    texto: 'Limpieza',
    icono: 'escoba',
    grupo: 'principal',
    orden: 30,
    permiso: 'estados.gestionar',
    tambienCon: {
      permiso: 'limpieza.propias',
      atajo: { ruta: '/limpieza', texto: 'Ver tus habitaciones de hoy' },
    },
    conPin: true,
    atajo: { ruta: '/limpieza', texto: 'Ver cómo van las habitaciones' },
  },
});
