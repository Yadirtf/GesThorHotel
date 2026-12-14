import { type MiddlewareHandler } from 'hono';
import { CABECERA_FIRMA, type RegistroNonces, verificarPeticion } from '@gesthor/firma-borde';
import { type Registro } from './registro.js';

export interface OpcionesFirmaEntrante {
  /** Secreto vigente primero; durante una rotación, también el anterior. */
  readonly secretos: () => readonly string[];
  readonly nonces: RegistroNonces;
  readonly registro: Registro;
  /** Segundos Unix; inyectable para pruebas. */
  readonly ahora?: () => number;
}

const segundosAhora = (): number => Math.floor(Date.now() / 1000);

/**
 * Acepta solo peticiones firmadas por el núcleo con el secreto compartido (ADR-0010): firma válida,
 * dentro de la ventana y con nonce no usado. Al cliente solo le dice 401, sin el motivo.
 */
export function exigirFirma(opciones: OpcionesFirmaEntrante): MiddlewareHandler {
  const ahora = opciones.ahora ?? segundosAhora;
  return async (c, next) => {
    const url = new URL(c.req.url);
    const peticion = {
      metodo: c.req.method,
      ruta: url.pathname + url.search,
      cuerpo: new Uint8Array(await c.req.arrayBuffer()),
    };
    const momento = ahora();
    const resultado = await verificarPeticion(peticion, {
      secretos: opciones.secretos(),
      cabecera: c.req.header(CABECERA_FIRMA),
      ahora: momento,
    });
    const motivo = resultado.ok
      ? (await opciones.nonces.registrarSiNuevo(
          resultado.valor.nonce,
          resultado.valor.venceEn,
          momento,
        ))
        ? null
        : 'nonce-repetido'
      : resultado.error;
    if (motivo) {
      opciones.registro.escribir('aviso', 'Petición sin firma válida', {
        motivo,
        ruta: url.pathname,
      });
      return c.json({ estado: 401, codigo: 'no-autorizado', mensaje: 'No autorizado.' }, 401);
    }
    await next();
    return undefined;
  };
}
