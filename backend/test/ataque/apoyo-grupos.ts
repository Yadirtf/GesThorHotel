import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { dia, sinFuga as sinFugaReservas } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { cruces, type Empleado, fotoVentas } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a las reservas de grupo (#93): pedidos legítimos, foto de lo guardado y grupos completos. */
export const GRUPOS = '/api/v1/grupos';
export const reservasDe = (grupoId: string): string => `${GRUPOS}/${grupoId}/reservas`;

/** Lo de 0043: ni en una respuesta ni en el registro. */
const FUGA_GRUPOS = /grupos_|grupo_id|\b23505\b|\b42501\b|deadlock/;
export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaReservas(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_GRUPOS);
}
/** Solo el código y el mensaje: ni de quién es ni qué hay guardado. */
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
  expect(Object.keys(r.json!).sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
}

export interface Habitacion {
  readonly reservaId: string;
  readonly tipoId: string;
  readonly personas: number;
}
/** `n` habitaciones para dos, de ese tipo. */
export const habitaciones = (tipoId: string, n: number): Habitacion[] =>
  Array.from({ length: n }, () => ({ reservaId: randomUUID(), tipoId, personas: 2 }));
/** Dos noches a $ 120.000 por habitación, que es lo que vale `enVenta`. */
const total = (lista: unknown): string =>
  `${240_000 * (Array.isArray(lista) ? lista.length : 0)}.00`;

export const venta = (lista: readonly unknown[], cambios: Record<string, unknown> = {}) => ({
  entrada: dia(10),
  salida: dia(12),
  planId: null as string | null,
  totalVisto: total(lista),
  habitaciones: lista,
  ...cambios,
});
export const pedidoGrupo = (lista: readonly unknown[], cambios: Record<string, unknown> = {}) => ({
  grupoId: randomUUID() as string,
  responsableId: null as string | null,
  ...venta(lista, cambios),
});
export const crear = (llamar: Llamar, cuerpo: unknown): Promise<Respuesta> =>
  llamar('POST', GRUPOS, cuerpo);
export const agregar = (llamar: Llamar, grupoId: string, cuerpo: unknown): Promise<Respuesta> =>
  llamar('POST', reservasDe(grupoId), cuerpo);
export const ver = (llamar: Llamar, grupoId: string): Promise<Respuesta> =>
  llamar('GET', `${GRUPOS}/${grupoId}`);

/** Vende un grupo de `n` (falla la prueba si no da 201) y devuelve lo pedido y lo respondido. */
export async function vendido(llamar: Llamar, tipoId: string, n = 2, cambios = {}) {
  const p = pedidoGrupo(habitaciones(tipoId, n), cambios);
  const r = await crear(llamar, p);
  sinFuga(r, 201, 'vender grupo');
  // Quién responde se dice por su nombre: el id de su ficha no sale.
  expect(r.texto).not.toMatch(/responsableId|huespedId/);
  return { p, r, ids: (p.habitaciones as Habitacion[]).map((h) => h.reservaId) };
}

export interface ReservaVista {
  readonly reservaId: string;
  readonly numero: number;
  readonly total: string;
  readonly huesped: string | null;
  readonly cancelacion: unknown;
  readonly grupo: { readonly grupoId: string; readonly responsable: string | null } | null;
}
export const reservasEn = (r: Respuesta): ReservaVista[] =>
  (r.json?.reservas ?? []) as ReservaVista[];

/** Reparte los intentos: vender grupos admite 10 por minuto y cuenta. */
export const porTurnos = (personal: () => readonly Empleado[]): (() => Llamar) => {
  let i = 0;
  return () => personal()[(i += 1) % personal().length]!.llamar;
};

/** Los grupos, lo vendido y sus eventos de los dos hoteles, como superusuario. */
const foto = async (): Promise<object[]> => {
  const { hotelA, hotelB } = inject('entorno');
  const grupos = await consultar(
    `SELECT 'grupo' AS t, to_jsonb(g)::text AS fila FROM grupos g WHERE empresa_id = ANY($1)
      UNION ALL SELECT 'evento', id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo = 'reservas.grupo-creado' ORDER BY 1, 2`,
    [[hotelA.empresaId, hotelB.empresaId]],
  );
  return [...grupos, ...(await fotoVentas())];
};
/** Nada de lo que intente `trabajo` puede vender, abrir un grupo ni cambiar lo vendido. */
export async function sinVender(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

/** Sin cruces ni grupos vacíos, a medias o sin su evento, y con los números seguidos en cada sede. */
export async function integros(): Promise<void> {
  const { hotelA, hotelB } = inject('entorno');
  expect(await cruces()).toBe(0);
  const mal = await consultar(
    `SELECT g.id, g.numero, count(r.id)::int AS reservas FROM grupos g
       LEFT JOIN reservas r ON (r.empresa_id, r.sede_id, r.grupo_id) = (g.empresa_id, g.sede_id, g.id)
      WHERE g.empresa_id = ANY($1)
      GROUP BY g.empresa_id, g.sede_id, g.id, g.numero
     HAVING count(r.id) < 2
         OR (SELECT count(*) FROM plataforma.outbox o WHERE (o.empresa_id, o.sede_id) = (g.empresa_id, g.sede_id)
               AND o.tipo = 'reservas.grupo-creado' AND o.carga->>'grupoId' = g.id::text) <> 1
         OR g.numero > (SELECT count(*) FROM grupos x WHERE (x.empresa_id, x.sede_id) = (g.empresa_id, g.sede_id))
      UNION ALL
     SELECT r.id, r.numero, -1 FROM reservas r
      WHERE r.empresa_id = ANY($1) AND r.grupo_id IS NOT NULL AND (
            (SELECT count(*) FROM estadias e WHERE e.empresa_id = r.empresa_id AND e.reserva_id = r.id) <> 1
         OR (SELECT count(*) FROM noches_reserva n WHERE n.empresa_id = r.empresa_id AND n.reserva_id = r.id) = 0
         OR (SELECT count(*) FROM plataforma.outbox o WHERE o.empresa_id = r.empresa_id
               AND o.tipo = 'reservas.reserva-creada' AND o.carga->>'reservaId' = r.id::text) <> 1)`,
    [[hotelA.empresaId, hotelB.empresaId]],
  );
  expect(mal).toEqual([]);
}
