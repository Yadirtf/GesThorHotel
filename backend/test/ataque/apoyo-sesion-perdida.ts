import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { renovar, type Sesion, sidDe, yo } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a la recuperación tras una respuesta perdida (#282, ADR-0040). */
export const rotDe = (token: string): number | undefined =>
  (JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as { rot?: number })
    .rot;

/** Como si hubieran pasado estos minutos desde todo lo que hizo la sesión. */
export async function pasan(token: string, minutos: number): Promise<void> {
  const valores = [sidDe(token), minutos * 60];
  await consultar(
    `UPDATE plataforma.refresh_usados SET usado_en = usado_en - make_interval(secs => $2) WHERE sesion_id = $1`,
    valores,
  );
  await consultar(
    `UPDATE plataforma.sesiones SET usada_en = usada_en - make_interval(secs => $2),
            activa_en = activa_en - make_interval(secs => $2) WHERE id = $1`,
    valores,
  );
}

export const abierta = (r: Respuesta): Sesion => {
  const token = r.json?.tokenAcceso;
  if (r.estado !== 200 || typeof token !== 'string' || !r.refresh)
    throw new Error(`No renovó: ${r.estado} ${r.texto}`);
  return { token, refresh: r.refresh };
};
/** Renueva y falla la prueba si no da un par nuevo. */
export const renovada = async (refresh: string): Promise<Sesion> => abierta(await renovar(refresh));
export const estadoYo = async (token: string): Promise<number> => (await yo(token)).estado;

export interface Fila {
  readonly motivo: string | null;
  readonly confirmada: boolean;
  readonly rotacion: number;
}
export const filaDe = async (token: string): Promise<Fila> =>
  (
    await consultar<Fila>(
      'SELECT motivo_revocacion AS motivo, confirmada, rotacion FROM plataforma.sesiones WHERE id = $1',
      [sidDe(token)],
    )
  )[0]!;
export const motivo = async (token: string) => (await filaDe(token)).motivo;

/** SQL como el rol y la cuenta que elija el atacante, y se guarda. Las filas, o el código del rechazo. */
export async function comoRol(
  rol: string,
  sql: string,
  valores: unknown[] = [],
  usuario = '',
  empresa = '',
) {
  const conexion = conectarComoApp(rol);
  const cliente = await conexion.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(
      `SELECT set_config('app.usuario_id', $1, true), set_config('app.empresa_id', $2, true)`,
      [usuario, empresa],
    );
    const { rows } = await cliente.query<Record<string, unknown>>(sql, valores);
    await cliente.query('COMMIT');
    return rows;
  } catch (error) {
    await cliente.query('ROLLBACK');
    return (error as { code?: string }).code ?? 'sin código';
  } finally {
    cliente.release();
    await conexion.pool.end();
  }
}
