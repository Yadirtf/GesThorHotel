import type { DescriptorFuncionalidad, ProveedorFuncionalidad } from '@/compartido/composicion';
import { mapearResultado, type Resultado } from '@/compartido/dominio/resultado';
import { leerEntorno } from '@/compartido/infraestructura/configuracion/entorno';
import { crearClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import { componerProveedores } from './composicion/componer-proveedores';

/**
 * Raíz de composición: lee el entorno, crea los adaptadores compartidos y con ellos
 * construye todas las funcionalidades. Devuelve el proveedor que las inyecta.
 */
export function crearDependencias(
  fuenteEntorno: Record<string, unknown>,
  descriptores: readonly DescriptorFuncionalidad[],
): Resultado<ProveedorFuncionalidad, string> {
  return mapearResultado(leerEntorno(fuenteEntorno), (entorno) =>
    componerProveedores(descriptores, {
      clienteHttp: crearClienteHttp({ urlBase: entorno.urlApi }),
    }),
  );
}
