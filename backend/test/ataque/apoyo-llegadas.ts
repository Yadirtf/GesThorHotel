import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { atacadas, limpiar, niega as niegaCambio } from './apoyo-cambios';
import { dia, sinFuga as sinFugaReservas } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, enVenta, RESERVAS, vendida } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al check-in (#98): reservas que entran hoy, pedidos legítimos y foto de lo guardado. */
export const rutaLlegada = (id: string) => `${RESERVAS}/${id}/llegada`;

/** Lo de 0053: ni en una respuesta ni en el registro. */
export const FUGA_LLEGADAS =
  /llegada_id|llegadas_|llego_o_se_solto|estadia_con_llegada|primera_?noche|marcada_?en|solo se alarga|huesped_id|deadlock|\b(23514|42501|23505)\b/i;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaReservas(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_LLEGADAS);
}
/** 409 con ese código, el mensaje y nada más. */
export function niega(r: Respuesta, codigo: string, muestra = codigo): void {
  niegaCambio(r, codigo, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_LLEGADAS);
  expect(Object.keys(r.json!).sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
}
export function noExiste(r: Respuesta, muestra: string): void {
  sinFuga(r, 404, muestra);
  expect(r.json?.codigo, muestra).toBe('reserva.no_encontrada');
}

export const pedido = (cambios: Record<string, unknown> = {}) => ({
  ...{ llegadaId: randomUUID() as string, huespedId: null as unknown },
  ...{ versionVista: 1 as unknown, yaEstaba: false as unknown },
  ...cambios,
});
export const ver = (llamar: Llamar, id: string) => llamar('GET', rutaLlegada(id));
export const llegar = (llamar: Llamar, id: string, cuerpo: unknown = pedido()) =>
  llamar('PUT', rutaLlegada(id), cuerpo);
export const deshacer = (
  llamar: Llamar,
  id: string,
  llegadaId: unknown,
  motivo = 'huesped-equivocado',
) => llamar('POST', `${rutaLlegada(id)}/deshacer`, { llegadaId, motivo });

/** Las deja limpias ahora, sin gastar el tope de nadie. */
export const limpias = (ids: readonly string[], estado = 'limpia') =>
  consultar(
    `INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado)
       SELECT empresa_id, sede_id, id, $2 FROM habitaciones WHERE id = ANY($1::uuid[])
     ON CONFLICT ON CONSTRAINT estados_habitacion_pkey DO UPDATE SET estado = excluded.estado`,
    [ids, estado],
  );
/** Un tipo nuevo con `n` habitaciones limpias. */
export async function limpiasEnVenta(dueno: Llamar, n: number) {
  const t = await enVenta(dueno, n);
  await limpias(t.ids);
  return t;
}
/** Una reserva de dos noches en esa habitación, que entra hoy. */
export const entraHoy = async (
  llamar: Llamar,
  tipoId: string,
  habitacionId: string,
  huespedId: string | null = null,
): Promise<string> =>
  (await vendida(llamar, tipoId, { habitacionId, huespedId, entrada: dia(0), salida: dia(2) })).p
    .reservaId;

/** Hace el check-in (falla la prueba si no da 200) y devuelve su id. */
export async function alojada(llamar: Llamar, id: string, cambios = {}): Promise<string> {
  const p = pedido(cambios);
  sinFuga(await llegar(llamar, id, p), 200, 'check-in');
  return p.llegadaId;
}

interface Anotado {
  readonly vigente: string | null;
  readonly version: number;
  readonly llegadas: number;
  readonly eventos: string[];
}
/** Lo guardado de esa reserva, como superusuario. */
export const anotado = async (id: string): Promise<Anotado> =>
  (
    await consultar<Anotado>(
      `SELECT llegada_id AS vigente, version,
              (SELECT count(*)::int FROM llegadas l WHERE l.reserva_id = $1::uuid) AS llegadas,
              ARRAY(SELECT tipo FROM plataforma.outbox
                     WHERE carga->>'reservaId' = $1::text AND tipo LIKE 'reservas.%llegada%' ORDER BY tipo) AS eventos
         FROM estadias WHERE reserva_id = $1::uuid`,
      [id],
    )
  )[0]!;
/** Como si se hubiera registrado hace esos minutos. */
export const envejecerLlegada = (llegadaId: string, minutos: number) =>
  consultar('UPDATE llegadas SET registrada_en = now() - make_interval(mins => $2) WHERE id = $1', [
    llegadaId,
    minutos,
  ]);

const foto = () =>
  consultar(
    `SELECT to_jsonb(l)::text AS fila FROM llegadas l WHERE empresa_id = ANY($1)
      UNION ALL SELECT to_jsonb(e)::text FROM estadias e WHERE empresa_id = ANY($1)
      UNION ALL SELECT id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo LIKE 'reservas.%' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` puede registrar, deshacer ni mover nada. */
export async function sinLlegar(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

export const enSede = (token: string, sede = inject('entorno').hotelA.sedeId) =>
  conToken(token, sede);

/** La estadía señala su llegada y la llegada a su reserva: se van antes que el resto. */
export async function limpiarLlegadas(): Promise<void> {
  await consultar('DELETE FROM estadias WHERE empresa_id = ANY($1)', [atacadas()]);
  await consultar('DELETE FROM firmas_llegada WHERE empresa_id = ANY($1)', [atacadas()]);
  await consultar('DELETE FROM llegadas WHERE empresa_id = ANY($1)', [atacadas()]);
  await consultar('DELETE FROM estados_habitacion WHERE empresa_id = ANY($1)', [atacadas()]);
  await limpiar();
}
