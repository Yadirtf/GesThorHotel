// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearRegistrarEmpresa } from './aplicacion/registrar-empresa';
import { crearServicioRegistroHttp } from './infraestructura/servicio-registro-http';
import { ProveedorRegistro } from './presentacion/contexto-registro';

export const funcionalidad = definirFuncionalidad({
  nombre: 'registro-empresa',
  fabrica: ({ clienteHttp, retoHumano }) => ({
    registrarEmpresa: crearRegistrarEmpresa(crearServicioRegistroHttp(clienteHttp)),
    retoHumano,
  }),
  Proveedor: ProveedorRegistro,
});
