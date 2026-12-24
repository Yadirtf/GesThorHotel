import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { atacadas } from './apoyo-cambios';
import { comoRol } from './apoyo-disponibilidad';
import { limpiarFolios, sinFuga as sinFugaFolios } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import type { Empleado } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a la caja por turno (#97): pedidos legítimos, lo guardado y la limpieza. */
export const CAJA = '/api/v1/caja';
export const TURNOS = `${CAJA}/turnos`;
export const NO_ESTA = 'caja.no_encontrada';
export const YA_CERRADA = 'caja.ya_cerrada';
const FUGA_CAJA =
  /turnos_caja|arqueos_caja|turno_id|abierto_por|cerrado_por|pago_en_su|caja_contada|una_abierta|cuentaId/;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaFolios(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_CAJA);
  if (estado !== 200)
    expect(r.texto, muestra).not.toMatch(
      /"base":"-?\d|"persona"|"arqueo"|esperado|"diferencias":\[/,
    );
}
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
}

export const mia = (llamar: Llamar) => llamar('GET', CAJA);
export const uno = (llamar: Llamar, turnoId: string) => llamar('GET', `${TURNOS}/${turnoId}`);
export const listar = (llamar: Llamar, estado = 'cerradas', resto = '') =>
  llamar('GET', `${TURNOS}?estado=${estado}${resto}`);
export const abrir = (llamar: Llamar, turnoId: unknown, base: unknown = '50000.00') =>
  llamar('POST', TURNOS, { turnoId, base });

const CEROS = { efectivo: '0.00', tarjeta: '0.00', nequi: '0.00', transferencia: '0.00' };
export const conteo = (cambios: Record<string, unknown> = {}): Record<string, unknown> => ({
  ...{ ...CEROS, efectivo: '50000.00' },
  ...cambios,
});
export const explicada = (medio: unknown, valor: unknown, motivo: unknown = 'sin-explicacion') => ({
  ...{ medio, valor, motivo },
});
export const cerrar = (
  llamar: Llamar,
  turnoId: string,
  contado: unknown = conteo(),
  diferencias: unknown = [],
) => llamar('POST', `${TURNOS}/${turnoId}/cierre`, { contado, diferencias });

/** Abre con $ 50.000 y devuelve el id. */
export async function conCaja(llamar: Llamar, turnoId: string = randomUUID()): Promise<string> {
  const r = await abrir(llamar, turnoId);
  sinFuga(r, 200, 'abrir');
  expect(r.json?.abierta).toMatchObject({ id: turnoId, base: '50000.00' });
  return turnoId;
}
export const cerrada = (r: Respuesta): boolean => r.estado === 200 && r.json?.turno !== null;
export const idsDe = (r: Respuesta): string[] =>
  ((r.json?.turnos ?? []) as { readonly id: string }[]).map((t) => t.id);

/** La caja guardada, como superusuario: quién la cerró, sus renglones y sus eventos en orden. */
export async function guardada(turnoId: string, empresaId = atacadas()[0]) {
  const [t] = await consultar<{ cerradoPor: string | null; arqueo: string[]; eventos: string[] }>(
    `SELECT cerrado_por AS "cerradoPor",
            ARRAY(SELECT concat_ws(' ', medio, esperado, contado, motivo) FROM arqueos_caja a
                   WHERE a.empresa_id = t.empresa_id AND a.turno_id = t.id ORDER BY medio) AS arqueo,
            ARRAY(SELECT replace(tipo, 'folios.caja-', '') FROM plataforma.outbox o
                   WHERE o.empresa_id = t.empresa_id AND o.tipo LIKE 'folios.caja-%'
                     AND o.carga->>'turnoId' = t.id::text ORDER BY ocurrido_en) AS eventos
       FROM turnos_caja t WHERE id = $1 AND empresa_id = $2`,
    [turnoId, empresaId],
  );
  return t;
}
/** A qué caja fue ese renglón, o el que lo anula. */
export async function cajaDe(movimientoId: string, columna: 'id' | 'anula_id' = 'id') {
  const [m] = await consultar<{ turno: string | null }>(
    `SELECT turno_id AS turno FROM movimientos_folio WHERE ${columna} = $1 AND empresa_id = $2`,
    [movimientoId, atacadas()[0]],
  );
  if (!m) throw new Error('El renglón no se guardó');
  return m.turno;
}

const foto = () =>
  consultar(
    `SELECT to_jsonb(t)::text AS fila FROM turnos_caja t WHERE empresa_id = ANY($1)
      UNION ALL SELECT to_jsonb(a)::text FROM arqueos_caja a WHERE empresa_id = ANY($1)
      UNION ALL SELECT id::text || turno_id FROM movimientos_folio
        WHERE empresa_id = ANY($1) AND turno_id IS NOT NULL
      UNION ALL SELECT id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo LIKE 'folios.caja-%' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` abre, cierra ni deja rastro en una caja. */
export async function sinTocarCajas(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

type ContextoSql = Parameters<typeof comoRol>[0];
/** Con las credenciales de la API y a nombre de esa cuenta: el código de error o las filas que tocó. */
export const sqlDe = (
  { cuentaId }: Pick<Empleado, 'cuentaId'>,
  contexto: ContextoSql,
  sql: string,
  valores: unknown[] = [],
): Promise<string | number | null> =>
  comoRol(contexto, async (c) => {
    await c.query(`SELECT set_config('app.usuario_id', $1, true)`, [cuentaId]);
    return (await c.query(sql, valores)).rowCount;
  }).catch((e: { code?: string }) => e.code ?? 'sin código');

/** Los pagos apuntan a su caja y la caja a su sede: se van en ese orden. */
export async function limpiarCajas(): Promise<void> {
  for (const tabla of ['repartos_folio', 'movimientos_folio', 'arqueos_caja', 'turnos_caja'])
    await consultar(`DELETE FROM ${tabla} WHERE empresa_id = ANY($1)`, [atacadas()]);
  await limpiarFolios();
}
