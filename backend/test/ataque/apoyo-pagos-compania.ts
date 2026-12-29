import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { inject } from 'vitest';
import { comoRol } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import { fiada } from './apoyo-traslados';
import { atacadas } from './apoyo-cambios';

/** Apoyo de los ataques a lo que pagan las empresas (#101, 0056): aún no hay ruta que lo escriba, así que va por SQL. */
export const ANOTAR = `INSERT INTO public.pagos_compania
  (empresa_id, sede_id, id, compania_id, monto, medio, retencion, anula_id, motivo)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`;
export type Cambios = Readonly<Record<string, unknown>>;

/** Un pago de $ 1.000 en efectivo, en la primera sede de A. */
export const pagoDe = (companiaId: string, cambios: Cambios = {}): unknown[] => {
  const { empresaId, sedeId: sede } = inject('entorno').hotelA;
  const base = { empresaId, sede, id: randomUUID(), companiaId, monto: '1000', medio: 'efectivo' };
  return Object.values({ ...base, retencion: null, anula: null, motivo: null, ...cambios });
};
export const retenido = (cambios: Cambios = {}) => ({
  ...{ medio: null, retencion: 'retefuente' },
  ...cambios,
});
export const inversoDe = (id: string, monto: string, cambios: Cambios = {}) => ({
  ...{ anula: id, monto: `-${monto}`, motivo: 'repetido' },
  ...cambios,
});

type Hotel = 'hotelA' | 'hotelB';
/** Una empresa que ya debe `monto` por esa reserva, como superusuario: pasar por la API tiene tope. */
export async function deudora(reservaId: string, monto: string, hotel: Hotel = 'hotelA') {
  const companiaId = await fiada(null, hotel);
  await fiarle(companiaId, reservaId, monto);
  return companiaId;
}
export const fiarle = (companiaId: string, reservaId: string, monto: string) =>
  consultar(
    `INSERT INTO traslados_folio
       (empresa_id, sede_id, id, reserva_id, cuenta, compania_id, monto, plazo_dias, registrado_por)
     SELECT empresa_id, sede_id, gen_random_uuid(), id, 1, $2, $3, 30,
            (SELECT cuenta_id FROM miembros m WHERE m.empresa_id = r.empresa_id ORDER BY 1 LIMIT 1)
       FROM reservas r WHERE id = $1 AND empresa_id = ANY($4)`,
    [reservaId, companiaId, monto, atacadas()],
  );

/** Lo que debe en esa sede, sin RLS. */
export async function deudaEn(companiaId: string, sedeId: string): Promise<number> {
  const [r] = await consultar<{ d: number }>(
    `SELECT coalesce(sum(valor), 0)::float8 AS d FROM deudas_compania
      WHERE compania_id = $1 AND sede_id = $2`,
    [companiaId, sedeId],
  );
  return r!.d;
}
export interface Guardado {
  readonly id: string;
  readonly monto: string;
  readonly medio: string | null;
  readonly retencion: string | null;
  readonly turno_id: string | null;
  readonly registrado_por: string;
  readonly anula_id: string | null;
}
export const pagosDe = (companiaId: string) =>
  consultar<Guardado>(
    'SELECT * FROM pagos_compania WHERE compania_id = $1 ORDER BY registrado_en, id',
    [companiaId],
  );
const foto = () =>
  consultar(
    `SELECT to_jsonb(p)::text AS fila FROM pagos_compania p
      UNION ALL SELECT to_jsonb(t)::text FROM traslados_folio t ORDER BY 1`,
    [],
  );
/** Nada de lo que intente `trabajo` queda en lo que pagan ni en lo que deben las empresas. */
export async function sinPagar(trabajo: () => Promise<void>): Promise<number> {
  const antes = await foto();
  await trabajo();
  const despues = await foto();
  return antes.length === despues.length && antes.every((f, i) => iguales(f, despues[i])) ? 0 : 1;
}
const iguales = (a: object, b?: object) => JSON.stringify(a) === JSON.stringify(b);

type ContextoSql = Parameters<typeof comoRol>[0];
/**
 * Escribe y se queda con la transacción abierta hasta que se le diga: así la carrera siempre ocurre.
 * `escrito` se cumple cuando ya corrió `trabajo`; `fin` da null o el código con que la base lo rechazó.
 */
export function sostenida(contexto: ContextoSql, trabajo: (c: PoolClient) => Promise<unknown>) {
  let soltar!: () => void;
  let avisar!: () => void;
  const puerta = new Promise<void>((r) => (soltar = r));
  const escrito = new Promise<void>((r) => (avisar = r));
  const fin = comoRol(contexto, async (c) => {
    await trabajo(c);
    avisar();
    await puerta;
    return null;
  })
    .catch((e: { code?: string; constraint?: string }) => e.constraint ?? e.code ?? 'sin código')
    .finally(avisar);
  return { escrito, fin, soltar };
}
