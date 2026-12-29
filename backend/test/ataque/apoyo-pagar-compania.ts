import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { cajasAbiertas, sinFuga as sinFugaFolios } from './apoyo-folios';
import { atacadas } from './apoyo-cambios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { CARTERA } from './apoyo-traslados';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a anotar y anular lo que paga una empresa por la API (#101): pedidos legítimos y lo guardado. */
type Cambios = Readonly<Record<string, unknown>>;
/** Lo de 0056: ni en una respuesta ni en el registro. */
export const FUGA_PAGAR =
  /pagos?_(de_)?compania|deudas?_(de_)?compania|companias_(saldo|archivada)|traslados_folio|turno|cuentaId|registrad[oa]_|anula_id|saldo a favor/;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaFolios(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_PAGAR);
  // Ni huésped, ni reserva, ni quién: solo cuánto falta.
  if (estado === 200) expect(Object.keys(r.json!), muestra).toEqual(['saldoEnSede']);
  else expect(r.texto, muestra).not.toMatch(/huesped|reserva|\d\.00|saldoEnSede/i);
}
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
}
export function queda(r: Respuesta, falta: number, muestra = 'saldo'): void {
  sinFuga(r, 200, muestra);
  expect(r.json, muestra).toEqual({ saldoEnSede: `${falta}.00` });
}

/** $ 1.000 en efectivo de una empresa que debe $ 100.000. */
export const pago = (cambios: Cambios = {}) => ({
  ...{ clase: 'pago' as unknown, pagoId: randomUUID() as string, monto: '1000.00' as unknown },
  ...{ saldoVisto: '100000.00' as unknown, medio: 'efectivo' as unknown },
  ...cambios,
});
export const retuvo = (cambios: Cambios = {}) => {
  const { pagoId, monto, saldoVisto } = pago();
  const retencion: unknown = 'retefuente';
  return { clase: 'retencion' as unknown, pagoId, monto, saldoVisto, retencion, ...cambios };
};
export const rutaPagos = (companiaId: string) => `${CARTERA}/${companiaId}/pagos`;
export const pagarle = (llamar: Llamar, companiaId: string, cuerpo: unknown = pago()) =>
  llamar('POST', rutaPagos(companiaId), cuerpo);
export const anularle = (
  llamar: Llamar,
  companiaId: string,
  pagoId: string,
  cuerpo: unknown = { motivo: 'repetido' },
) => llamar('POST', `${rutaPagos(companiaId)}/${pagoId}/anulacion`, cuerpo);

/** Lo anota (falla la prueba si no da 200) y devuelve su id. */
export async function pagado(
  llamar: Llamar,
  companiaId: string,
  cuerpo: { readonly pagoId: string } = pago(),
): Promise<string> {
  sinFuga(await pagarle(llamar, companiaId, cuerpo), 200, 'pagar');
  return cuerpo.pagoId;
}
export const codigos = (rs: readonly Respuesta[]) =>
  rs.map((r) => (r.estado === 200 ? 'ok' : (r.json?.codigo as string))).sort();

/** Cuántos renglones y cuántos eventos dejó la empresa. */
export async function rastro(companiaId: string): Promise<[renglones: number, eventos: number]> {
  const [r] = await consultar<{ n: number; e: number }>(
    `SELECT (SELECT count(*)::int FROM pagos_compania WHERE compania_id = $1::uuid) AS n,
            (SELECT count(*)::int FROM plataforma.outbox WHERE carga->>'companiaId' = $1::text
                AND tipo ~ '^folios[.](pago-de-empresa|retencion)-') AS e`,
    [companiaId],
  );
  return [r!.n, r!.e];
}

const foto = () =>
  consultar(
    `SELECT to_jsonb(p)::text AS fila FROM pagos_compania p WHERE empresa_id = ANY($1)
      UNION ALL SELECT to_jsonb(t)::text FROM traslados_folio t WHERE empresa_id = ANY($1)
      UNION ALL SELECT id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo LIKE 'folios.%' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` anota, anula ni deja un evento. */
export async function sinCobrar(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}
export { cajasAbiertas };
