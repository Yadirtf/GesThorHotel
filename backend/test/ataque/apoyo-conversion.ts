import type { PoolClient } from 'pg';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { consultar } from './apoyo-habitaciones';
import { pedir, type Respuesta } from './cliente';

/** Apoyo de los ataques a la conversión del armador (#83, ADR-0022): contar, leer y mirar o bloquear la base. */
export const PASOS = '/api/v1/conversion/pasos';
export const CONSOLA = '/api/v1/consola/conversion';
export const NOMBRES = [
  'armador-abierto',
  'armador-precio',
  'armador-cuenta',
  'armador-whatsapp',
  'cuenta-creada',
] as const;

/** Funciones, tabla y códigos de 0036: ni en una respuesta ni en el registro. */
export const FUGA_CONVERSION =
  /plataforma\.|conversion_diaria|contar_paso|leer_conversion|operador_vigente|plpgsql|\b55P03\b|\b42501\b|\b22023\b/;

let red = 0;
/** Tramo de redes del archivo (127.0.tramo.x en adelante): dos archivos que compartan red compartirían su cupo. */
export const usarRedesDesde = (tramo: number): void => {
  red = tramo * 256;
};
export const redNueva = (): number => (red += 1);

export const contar = (
  cuerpo: unknown = { paso: 'armador-abierto' },
  desde = redNueva(),
  cabeceras: Record<string, string> = {},
): Promise<Respuesta> => pedir('POST', PASOS, { cuerpo, cabeceras, desde });

export const leer = (
  token: string | null,
  consulta = '?dias=7',
  cabeceras: Record<string, string> = {},
): Promise<Respuesta> =>
  pedir('GET', `${CONSOLA}${consulta}`, {
    cabeceras: { ...(token === null ? {} : { Authorization: `Bearer ${token}` }), ...cabeceras },
    desde: redNueva(),
  });

/** Toda la tabla, como superusuario, para comparar antes y después. */
export const fotoConversion = (): Promise<{ dia: string; paso: string; veces: number }[]> =>
  consultar(
    'SELECT dia::text, paso, veces FROM plataforma.conversion_diaria ORDER BY dia, paso',
    [],
  );
export const vaciar = () => consultar('DELETE FROM plataforma.conversion_diaria', []);
export const veces = async (paso: string): Promise<number> =>
  (await fotoConversion()).filter((f) => f.paso === paso).reduce((n, f) => n + f.veces, 0);

/** Corre el trabajo con la base bloqueada por otro, y siempre la suelta. */
export async function conBloqueo<T>(sql: string, trabajo: () => Promise<T>): Promise<T> {
  const admin = conectarBasePrueba();
  const cliente: PoolClient = await admin.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(sql);
    return await trabajo();
  } finally {
    await cliente.query('ROLLBACK');
    cliente.release();
    await admin.pool.end();
  }
}
