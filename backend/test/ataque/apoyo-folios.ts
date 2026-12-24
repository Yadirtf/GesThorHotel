import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { atacadas, limpiar } from './apoyo-cambios';
import { dia, sinFuga as sinFugaReservas } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { type Empleado, RESERVAS, vendida } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a la cuenta de la reserva (#86): pedidos legítimos y foto de lo anotado. */
export const FUGA_FOLIOS =
  /movimientos_folio|repartos_folio|registrado_en|empresa_id|sede_id|advisory|row-level|deadlock|\b(40P01|42501|23505|23514|22P02|22021|22003)\b/;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaReservas(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_FOLIOS);
}
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
}

export const consumo = (cambios: Record<string, unknown> = {}) => ({
  movimientoId: randomUUID() as string,
  concepto: 'Agua' as unknown,
  monto: '5000.00' as unknown,
  ...cambios,
});
export const pago = (cambios: Record<string, unknown> = {}) => ({
  movimientoId: randomUUID() as string,
  medio: 'efectivo' as unknown,
  monto: '240000.00' as unknown,
  saldoVisto: '240000.00' as unknown,
  ...cambios,
});

export const folioDe = (reservaId: string) => `${RESERVAS}/${reservaId}/folio`;
export const ver = (llamar: Llamar, id: string) => llamar('GET', folioDe(id));
export const cargar = (llamar: Llamar, id: string, cuerpo: unknown = consumo()) =>
  llamar('POST', `${folioDe(id)}/consumos`, cuerpo);
export const pagarSinAbrir = (llamar: Llamar, id: string, cuerpo: unknown = pago()) =>
  llamar('POST', `${folioDe(id)}/pagos`, cuerpo);
export async function pagar(...pedido: Parameters<typeof pagarSinAbrir>) {
  await cajasAbiertas(pedido[1]);
  return pagarSinAbrir(...pedido);
}
export const saldoDe = async (llamar: Llamar, id: string): Promise<unknown> =>
  (await ver(llamar, id)).json?.saldo;

/** Todo el personal con su caja abierta donde está esa reserva (#97): se ataca lo que viene después de esa regla. */
export const cajasAbiertas = (reservaId: string) =>
  consultar(
    `INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, base)
     SELECT r.empresa_id, r.sede_id, gen_random_uuid(), m.cuenta_id, 0
       FROM reservas r JOIN miembros m USING (empresa_id)
      WHERE r.id::text = lower($1) ORDER BY m.cuenta_id ON CONFLICT DO NOTHING`,
    [reservaId],
  );

/** Dos noches desde hoy, $ 240.000: admite consumos y pagos. Devuelve el id de la reserva. */
export const desdeHoy = async (llamar: Llamar, tipoId: string, cambios = {}): Promise<string> =>
  (await vendida(llamar, tipoId, { entrada: dia(0), salida: dia(2), ...cambios })).p.reservaId;

/** Rota las cuentas: cada una tiene su tope por minuto. */
export function turnos(personal: () => readonly Empleado[]): () => Llamar {
  let turno = 0;
  return () => {
    const quienes = personal();
    return quienes[(turno += 1) % quienes.length]!.llamar;
  };
}

interface Anotado {
  readonly tipo: string;
  readonly monto: string;
  readonly concepto: string | null;
  readonly eventos: number;
}
/** Lo anotado en una reserva y cuántos eventos dejó cada renglón, como superusuario. */
export const anotados = (reservaId: string, empresaId = atacadas()[0]) =>
  consultar<Anotado>(
    `SELECT tipo, monto::text, concepto,
            (SELECT count(*)::int FROM plataforma.outbox o WHERE o.empresa_id = m.empresa_id
                AND o.tipo LIKE 'folios.%' AND o.carga->>'movimientoId' = m.id::text) AS eventos
       FROM movimientos_folio m WHERE reserva_id = $1 AND empresa_id = $2
      ORDER BY registrado_en, id`,
    [reservaId, empresaId],
  );

const foto = () =>
  consultar(
    `SELECT to_jsonb(m)::text AS fila FROM movimientos_folio m WHERE empresa_id = ANY($1)
      UNION ALL SELECT to_jsonb(r)::text FROM repartos_folio r WHERE empresa_id = ANY($1)
      UNION ALL SELECT id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo LIKE 'folios.%' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` puede anotar ni cambiar lo anotado. */
export async function sinAnotar(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

/** Siembra `n` renglones de un peso como superusuario, para llegar cerca del tope. */
export const rellenarFolio = (reservaId: string, tipo: 'consumo' | 'pago', n: number) =>
  consultar(
    `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio)
     SELECT empresa_id, sede_id, gen_random_uuid(), id, $2, 1,
            CASE $2 WHEN 'consumo' THEN 'Relleno' END, CASE $2 WHEN 'pago' THEN 'efectivo' END
       FROM reservas, generate_series(1, $3::int) WHERE id = $1 AND empresa_id = ANY($4)`,
    [reservaId, tipo, n, atacadas()],
  );

/** Los repartos apuntan a su consumo (#96), los movimientos a su reserva y a su caja, sin cascada: se van antes. */
export async function limpiarFolios(): Promise<void> {
  for (const tabla of ['repartos_folio', 'movimientos_folio', 'arqueos_caja', 'turnos_caja'])
    await consultar(`DELETE FROM ${tabla} WHERE empresa_id = ANY($1)`, [atacadas()]);
  await limpiar();
}
