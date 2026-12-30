import type { ComponentType, ReactNode } from 'react';

import type { RetoHumano } from '../dominio/reto-humano';
import type { AlmacenVisita } from '../infraestructura/http/almacen-visita';
import type { ClienteHttp } from '../infraestructura/http/cliente-http';
import type { AlmacenSedeActiva } from '../infraestructura/http/sede-activa';
import type { AlmacenTokenAcceso } from '../infraestructura/http/token-acceso';
import type { EntradaMenu } from './entrada-menu';

/**
 * Lo que app/ entrega a cada funcionalidad para construir sus adaptadores.
 * Solo servicios transversales: una funcionalidad nunca recibe casos de uso de otra.
 */
export interface ContextoComposicion {
  readonly clienteHttp: ClienteHttp;
  /** Token de acceso en memoria que el cliente HTTP envía. Solo la funcionalidad de sesión lo escribe. */
  readonly tokenAcceso: AlmacenTokenAcceso;
  /** Sede en la que se trabaja, que el cliente HTTP envía. Solo la funcionalidad de acceso la escribe. */
  readonly sedeActiva: AlmacenSedeActiva;
  /** El acceso de soporte abierto, que el cliente HTTP usa en vez de la sesión. Solo la funcionalidad de soporte lo escribe (#118). */
  readonly visita: AlmacenVisita;
  /** Verificación humana (Turnstile) para registro e inicio de sesión; null sin clave de sitio. */
  readonly retoHumano: RetoHumano | null;
  /** Abre el WebSocket de la API que avisa de los cambios (ADR-0023); null si no hay en vivo. */
  readonly abrirSocket: (() => WebSocket) | null;
}

/**
 * Proveedor ya armado: inyecta los casos de uso de una funcionalidad en su subárbol.
 * Los proveedores son independientes entre sí: el orden de anidación no puede importar.
 */
export type ProveedorFuncionalidad = ComponentType<{ readonly children: ReactNode }>;

/**
 * Lo que cada funcionalidad exporta como `funcionalidad` desde su composicion.ts.
 * app/ descubre los descriptores solo, así que agregar una funcionalidad no toca app/.
 */
export interface DescriptorFuncionalidad {
  /** Nombre único, igual a la carpeta de la funcionalidad. Fija el orden de anidación. */
  readonly nombre: string;
  /** Construye adaptadores y casos de uso una sola vez y devuelve el proveedor que los inyecta. */
  readonly componer: (contexto: ContextoComposicion) => ProveedorFuncionalidad;
  /** Su lugar en el menú; sin ella no aparece (sesión, registro). */
  readonly menu?: EntradaMenu;
}
