// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosTarifas } from './aplicacion/casos-tarifas';
import { crearServicioTarifasHttp } from './infraestructura/servicio-tarifas-http';
import { ProveedorTarifas } from './presentacion/contexto-tarifas';

export const funcionalidad = definirFuncionalidad({
  nombre: 'tarifas',
  fabrica: ({ clienteHttp }) => crearCasosTarifas(crearServicioTarifasHttp(clienteHttp)),
  Proveedor: ProveedorTarifas,
  menu: {
    ruta: '/tarifas',
    texto: 'Tarifas',
    icono: 'etiqueta',
    grupo: 'sede',
    orden: 20,
    permiso: 'tarifas.gestionar',
    atajo: { ruta: '/tarifas/precios', texto: 'Cambiar precios' },
  },
});
