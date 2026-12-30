import { expect, inject } from 'vitest';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { FUGA_CORTESIAS, sinFuga } from './apoyo-cortesias';
import { type Sesion, sidDe } from './apoyo-dispositivos';
import { enviar } from './apoyo-oferta';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a la lista de clientes de la consola (#112, 0065). */
export const HOTELES = '/api/v1/consola/hoteles';
export const FUNCIONES = [
  'hoteles_para_operador',
  'planes_para_operador',
  'derechos_para_operador',
] as const;

/** Lo de 0065 que no puede salir ni en una respuesta ni en el registro. */
export const FUGA_CLIENTES = new RegExp(
  `${FUGA_CORTESIAS.source}|_para_operador|gesthor_consola|ordenes_plan|oferta_planes|razon_social|registrado_en|pago_ref|Motivo secreto`,
);

export interface Cliente {
  readonly hotelId: string;
  readonly razonSocial: string;
  readonly sedes: { readonly cuantas: number; readonly nombres: string[] };
  readonly plan: { readonly nombre: string } | null;
  readonly modulos: { readonly modulo: string; readonly sedes: number }[];
}
export const clientesDe = (r: Respuesta): Cliente[] => (r.json?.clientes ?? []) as Cliente[];

/** Cada operadora puede pedir 30 por minuto: los archivos se reparten las cuentas para no gastarse el cupo. */
export const lista = (token: string | null, consulta = '', extra = {}): Promise<Respuesta> =>
  enviar(token, 'GET', HOTELES + consulta, undefined, extra);

export function sinFugaClientes(r: Respuesta, estado: number, muestra: string): void {
  sinFuga(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_CLIENTES);
}

/** Todas las claves de un JSON, a cualquier profundidad. */
export function claves(valor: unknown, vistas = new Set<string>()): string[] {
  if (Array.isArray(valor)) valor.forEach((v) => claves(v, vistas));
  else if (typeof valor === 'object' && valor !== null)
    for (const [clave, v] of Object.entries(valor)) claves(v, vistas.add(clave));
  return [...vistas].sort();
}

export type Operadora = Sesion & { readonly cuentaId: string };
export interface Contexto {
  readonly rol?: string;
  readonly usuario?: string;
  readonly empresa?: string;
  readonly sedes?: string;
}
type Fila = Record<string, unknown>;
export interface EnBase {
  /** Las filas, o el código con que PostgreSQL rechazó; la transacción sigue viva. */
  probar(sql: string): Promise<Fila[] | string>;
  /** Las filas; si falla, la transacción queda rota. */
  leer(sql: string): Promise<Fila[]>;
}

/** Una transacción con el rol y el contexto que elija el atacante, siempre deshecha. */
export async function enBase<T>(ctx: Contexto, trabajo: (b: EnBase) => Promise<T>): Promise<T> {
  const conexion = conectarComoApp(ctx.rol ?? 'gesthor_app');
  const cliente = await conexion.pool.connect();
  const leer = async (sql: string) => (await cliente.query<Fila>(sql)).rows;
  try {
    await cliente.query('BEGIN');
    await cliente.query(
      `SELECT set_config('app.usuario_id', $1, true), set_config('app.empresa_id', $2, true),
              set_config('app.sedes', $3, true)`,
      [ctx.usuario ?? '', ctx.empresa ?? '', ctx.sedes ?? ''],
    );
    return await trabajo({
      leer,
      async probar(sql) {
        await cliente.query('SAVEPOINT ataque');
        try {
          return await leer(sql);
        } catch (error) {
          await cliente.query('ROLLBACK TO SAVEPOINT ataque');
          return (error as { code?: string }).code ?? 'sin código';
        }
      },
    });
  } finally {
    await cliente.query('ROLLBACK');
    cliente.release();
    await conexion.pool.end();
  }
}

/** El contexto que la API le pone a esa operadora, que es del hotel A. */
export const contextoDe = (op: Operadora): Contexto => ({
  usuario: op.cuentaId,
  empresa: inject('entorno').hotelA.empresaId,
});

/** Las tres funciones con esa sesión; `hoteles` es una expresión SQL de tipo uuid[]. */
export const llamadas = (sid: string | null, hoteles: string, cuantos = '10'): string[] => {
  const s = sid === null ? 'NULL' : `'${sid}'`;
  return [
    `SELECT * FROM plataforma.hoteles_para_operador(${s}, NULL, ${cuantos})`,
    `SELECT * FROM plataforma.planes_para_operador(${s}, ${hoteles})`,
    `SELECT * FROM plataforma.derechos_para_operador(${s}, ${hoteles})`,
  ];
};
export const sid = (s: Sesion): string => sidDe(s.token);
export const arreglo = (ids: readonly (string | null)[]): string =>
  `ARRAY[${ids.map((id) => (id === null ? 'NULL' : `'${id}'`)).join(',')}]::uuid[]`;
