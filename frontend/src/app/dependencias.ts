import type { DescriptorFuncionalidad, ProveedorFuncionalidad } from '@/compartido/composicion';
import { mapearResultado, type Resultado } from '@gesthor/dominio';
import { leerEntorno } from '@/compartido/infraestructura/configuracion/entorno';
import { crearClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { crearAlmacenSedeActiva } from '@/compartido/infraestructura/http/sede-activa';
import { crearAlmacenTokenAcceso } from '@/compartido/infraestructura/http/token-acceso';
import { crearRetoTurnstile } from '@/compartido/infraestructura/verificacion/reto-turnstile';

import { componerProveedores } from './composicion/componer-proveedores';

const RUTA_EN_VIVO = '/api/v1/tiempo-real';

/**
 * Raíz de composición: lee el entorno, crea los adaptadores compartidos y con ellos
 * construye todas las funcionalidades. Devuelve el proveedor que las inyecta.
 */
export function crearDependencias(
  fuenteEntorno: Record<string, unknown>,
  descriptores: readonly DescriptorFuncionalidad[],
): Resultado<ProveedorFuncionalidad, string> {
  return mapearResultado(leerEntorno(fuenteEntorno), (entorno) => {
    const tokenAcceso = crearAlmacenTokenAcceso();
    const sedeActiva = crearAlmacenSedeActiva();
    return componerProveedores(descriptores, {
      clienteHttp: crearClienteHttp({
        urlBase: entorno.urlApi,
        tokenAcceso: () => tokenAcceso.leer(),
        sedeActiva: () => sedeActiva.leer(),
      }),
      tokenAcceso,
      sedeActiva,
      retoHumano: crearRetoTurnstile(entorno.sitioTurnstile),
      abrirSocket: () => new WebSocket(`${entorno.urlApi.replace(/^http/, 'ws')}${RUTA_EN_VIVO}`),
    });
  });
}
