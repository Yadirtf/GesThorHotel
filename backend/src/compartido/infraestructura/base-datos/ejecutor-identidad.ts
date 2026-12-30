import { sql } from 'drizzle-orm';
import { dispositivoActual, soporteActual } from '../observabilidad/contexto-peticion';
import type { ConexionBaseDatos } from './conexion-base-datos';
import type { Transaccion } from './transaccion';

/**
 * Quién actúa en una transacción de identidad: la cuenta y, una vez abierta la sesión, su empresa. No lleva
 * sedes: las sedes del miembro se leen dentro de la transacción (ADR-0012 §Excepciones a ADR-0005).
 */
export interface ContextoIdentidad {
  readonly cuentaId: string | null;
  readonly empresaId: string | null;
}

/**
 * Transacciones de la capa de sesión (ADR-0012): iniciar sesión ocurre antes de saber la empresa, y la guarda
 * de autenticación comprueba la sesión antes de conocer la sede. Fija solo app.usuario_id y app.empresa_id;
 * con ellos RLS ya aísla por empresa y las funciones de gesthor_identidad saben de quién se trata. Solo lo usa
 * el módulo de identidad y, para sus funciones de operador (ADR-0020), `oferta` y las lecturas de la consola (#74, #112), y
 * `cobros` para saber de quién es un pago (ADR-0021), y `conversion`, que no es de nadie (ADR-0022); lo vigila dependency-cruiser.
 */
export interface EjecutorIdentidad {
  ejecutar<T>(contexto: ContextoIdentidad, trabajo: (tx: Transaccion) => Promise<T>): Promise<T>;
}

/**
 * Con gesthor_app (DATABASE_URL): comprueba la sesión del token en cada petición. null sin DATABASE_URL.
 */
export const EJECUTOR_IDENTIDAD = Symbol('EjecutorIdentidad');

/**
 * Con gesthor_sesion (DATABASE_URL_SESION): lee credenciales y abre, rota y cierra sesiones. Ningún otro rol
 * puede, así que una inyección SQL en un módulo de negocio no emite sesiones. null sin esa conexión.
 */
export const EJECUTOR_SESION = Symbol('EjecutorSesion');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function crearEjecutorIdentidad(conexion: ConexionBaseDatos): EjecutorIdentidad {
  return {
    ejecutar(contexto, trabajo) {
      const ids = [contexto.cuentaId, contexto.empresaId].filter((id) => id !== null);
      if (!ids.every((id) => UUID.test(id))) {
        return Promise.reject(new Error('Contexto de identidad con identificadores inválidos'));
      }
      const soporte = soporteActual();
      return conexion.db.transaction(
        async (tx) => {
          await tx.execute(sql`
          SELECT set_config('app.usuario_id', ${contexto.cuentaId ?? ''}, true),
                 set_config('app.empresa_id', ${contexto.empresaId ?? ''}, true),
                 set_config('app.dispositivo', ${dispositivoActual()}, true),
                 set_config('app.soporte', ${soporte}, true)`);
          return trabajo(tx);
        },
        soporte === '' ? undefined : { accessMode: 'read only' },
      );
    },
  };
}
