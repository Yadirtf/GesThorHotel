import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { atacadas } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { pagar, pago, sinFuga as sinFugaFolios } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, FUGA_LLEGADAS, limpiasEnVenta } from './apoyo-llegadas';
import { RESERVAS, vendida } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al check-out (#102): quien se va hoy, pedidos legítimos y lo que quedó anotado. */
export const rutaSalida = (id: string) => `${RESERVAS}/${id}/salida`;
/** Lo de 0057: ni en una respuesta ni en el registro. */
export const FUGA_SALIDAS =
  /salida_id|salidas_(pkey|de_reserva|reserva)|salio_quien_llego|salida_registrada|estadia_con_salida|estadia_acortada|salida_reservada|se deshace sola/;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaFolios(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_SALIDAS);
  expect(r.texto, muestra).not.toMatch(FUGA_LLEGADAS);
}
/** El código y el mensaje, sin decir cuánto falta. */
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
  expect(Object.keys(r.json!).sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
  expect(r.texto, muestra).not.toMatch(/\.00|\$/);
}

export const salir = (llamar: Llamar, id: string, salidaId: unknown = randomUUID()) =>
  llamar('PUT', rutaSalida(id), { salidaId });
export const volver = (
  llamar: Llamar,
  id: string,
  salidaId: unknown,
  motivo: unknown = 'sigue-alojado',
) => llamar('POST', `${rutaSalida(id)}/deshacer`, { salidaId, motivo });
/** Sale (falla la prueba si no da 200) y devuelve su id. */
export async function salio(llamar: Llamar, id: string): Promise<string> {
  const salidaId = randomUUID();
  const r = await salir(llamar, id, salidaId);
  sinFuga(r, 200, 'check-out');
  expect(r.json?.cierre).toMatchObject({ salidaId });
  return salidaId;
}

/** Un tipo con habitaciones limpias que se van usando de a una: una noche de $ 120.000 que termina hoy. */
export async function quienesSalen(dueno: Llamar, n: number) {
  const t: TipoSembrado = await limpiasEnVenta(dueno, n);
  let usadas = 0;
  const sinLlegada = async (llamar: Llamar, cambios: Record<string, unknown> = {}) => {
    const habitacionId = t.ids[(usadas += 1) - 1]!;
    const fechas = { habitacionId, entrada: dia(-1), salida: dia(0), totalVisto: '120000.00' };
    const { p } = await vendida(llamar, t.tipoId, { ...fechas, ...cambios });
    return { id: p.reservaId, habitacionId };
  };
  const debiendo = async (llamar: Llamar, cambios: Record<string, unknown> = {}) => {
    const r = await sinLlegada(llamar, cambios);
    return { ...r, llegadaId: await alojada(llamar, r.id, { yaEstaba: true }) };
  };
  const pagada = async (llamar: Llamar, cambios: Record<string, unknown> = {}) => {
    const r = await debiendo(llamar, cambios);
    const p = pago({ monto: '120000.00', saldoVisto: '120000.00' });
    sinFuga(await pagar(llamar, r.id, p), 200, 'pagar');
    return { ...r, pagoId: p.movimientoId };
  };
  return { ...t, sinLlegada, debiendo, pagada };
}
export type QuienesSalen = Awaited<ReturnType<typeof quienesSalen>>;

interface Anotado {
  readonly vigente: string | null;
  readonly salidas: number;
  readonly eventos: string[];
  readonly estado: string;
}
/** Lo guardado de esa reserva, como superusuario. */
export const anotado = async (id: string): Promise<Anotado> =>
  (
    await consultar<Anotado>(
      `SELECT salida_id AS vigente,
              (SELECT count(*)::int FROM salidas s WHERE s.reserva_id = $1::uuid) AS salidas,
              ARRAY(SELECT replace(tipo, 'folios.', '') FROM plataforma.outbox WHERE carga->>'reservaId' = $1::text
                     AND tipo IN ('folios.estadia-cerrada', 'folios.salida-deshecha')
                     ORDER BY ocurrido_en, tipo) AS eventos,
              (SELECT estado FROM estados_habitacion h WHERE h.empresa_id = e.empresa_id
                  AND h.habitacion_id = e.habitacion_id) AS estado
         FROM estadias e WHERE reserva_id = $1::uuid`,
      [id],
    )
  )[0]!;
/** Como si se hubiera hecho hace esos segundos. */
export const envejecer = (salidaId: string, segundos: number) =>
  consultar('UPDATE salidas SET registrada_en = now() - make_interval(secs => $2) WHERE id = $1', [
    salidaId,
    segundos,
  ]);

const foto = () =>
  consultar(
    `SELECT to_jsonb(s)::text AS fila FROM salidas s WHERE empresa_id = ANY($1)
      UNION ALL SELECT to_jsonb(e)::text FROM estadias e WHERE empresa_id = ANY($1)
      UNION ALL SELECT to_jsonb(h)::text FROM estados_habitacion h WHERE empresa_id = ANY($1)
      UNION ALL SELECT id::text FROM plataforma.outbox WHERE empresa_id = ANY($1)
         AND tipo ~ '^(folios|reservas|habitaciones)[.]' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` cierra, reabre, ensucia ni deja un evento. */
export async function sinSalir(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}
