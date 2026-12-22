// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearCasosPoliticas } from './aplicacion/casos-politicas';
import { crearServicioPoliticasHttp } from './infraestructura/servicio-politicas-http';
import { ProveedorPoliticas } from './presentacion/contexto-politicas';

export const funcionalidad = definirFuncionalidad({
  nombre: 'politicas',
  fabrica: ({ clienteHttp }) => crearCasosPoliticas(crearServicioPoliticasHttp(clienteHttp)),
  Proveedor: ProveedorPoliticas,
  menu: {
    ruta: '/politicas',
    texto: 'Políticas',
    icono: 'recibo',
    grupo: 'sede',
    orden: 30,
    permiso: 'reservas.gestionar',
    conPin: true,
  },
});
