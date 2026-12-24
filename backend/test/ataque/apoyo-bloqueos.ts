import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { atacadas } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { sinFuga as sinFugaGrupos } from './apoyo-grupos';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { cruces } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a apartar habitaciones (#93, ADR-0027): pedidos legítimos, foto y reglas de lo guardado. */
export const BLOQUEOS = '/api/v1/bloqueos';
export const rutaPlazo = (id: string): string => `${BLOQUEOS}/${id}/plazo`;
export const rutaLiberar = (id: string): string => `${BLOQUEOS}/${id}/liberacion`;

/** Lo de 0044: ni en una respuesta ni en el registro. */
export const FUGA_BLOQUEOS =
  /bloqueos_|habitaciones_apartadas|bloqueo_id|soltado|hoy_en_hotel|apartada_sin_cruces|cambiar_lo_vivo|\b42703\b/;
export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaGrupos(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_BLOQUEOS);
}
/** Solo el código y el mensaje (y el campo, si es un dato mal escrito). */
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
  const claves = Object.keys(r.json ?? {}).filter((c) => c !== 'campos');
  expect(claves.sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
}

/** Aparta `cuantas` de ese tipo, del día 10 al 12 y hasta el 5, para un grupo nuevo sin responsable. */
export const pedidoBloqueo = (
  tipoId: string,
  cuantas = 1,
  cambios: Record<string, unknown> = {},
) => ({
  bloqueoId: randomUUID() as string,
  grupoId: randomUUID() as string,
  responsableId: null as string | null | undefined,
  entrada: dia(10) as unknown,
  salida: dia(12) as unknown,
  hasta: dia(5) as unknown,
  habitaciones: [{ tipoId, cuantas }] as unknown,
  ...cambios,
});
/** Para un grupo que ya existe: el responsable no se manda. */
export const masPara = (grupoId: string, tipoId: string, cuantas = 1, cambios = {}) =>
  pedidoBloqueo(tipoId, cuantas, { grupoId, responsableId: undefined, ...cambios });

export const apartar = (llamar: Llamar, cuerpo: unknown): Promise<Respuesta> =>
  llamar('POST', BLOQUEOS, cuerpo);
export const plazo = (
  llamar: Llamar,
  id: string,
  hasta: unknown,
  hastaVista: unknown = dia(5),
): Promise<Respuesta> => llamar('PUT', rutaPlazo(id), { hasta, hastaVista });
export const liberar = (llamar: Llamar, id: string): Promise<Respuesta> =>
  llamar('POST', rutaLiberar(id));

/** Aparta (falla la prueba si no da 201) y devuelve lo pedido y lo respondido. */
export async function apartado(llamar: Llamar, tipoId: string, cuantas = 1, cambios = {}) {
  const p = pedidoBloqueo(tipoId, cuantas, cambios);
  const r = await apartar(llamar, p);
  sinFuga(r, 201, 'apartar');
  return { p, r };
}

export interface BloqueoVisto {
  readonly bloqueoId: string;
  readonly entrada: string;
  readonly salida: string;
  readonly hasta: string;
  readonly habitaciones: readonly { readonly tipo: string; readonly cuantas: number }[];
}
export const apartadasEn = (r: Respuesta): BloqueoVisto[] =>
  (r.json?.apartadas ?? []) as BloqueoVisto[];

export interface Guardado {
  readonly hasta: string;
  readonly soltado: boolean;
  readonly habitaciones: number;
}
/** Cómo quedó, como superusuario. */
export const guardado = async (bloqueoId: string): Promise<Guardado | undefined> =>
  (
    await consultar<Guardado>(
      `SELECT b.hasta::text, b.soltado, (SELECT count(*)::int FROM habitaciones_apartadas a
          WHERE (a.empresa_id, a.sede_id, a.bloqueo_id) = (b.empresa_id, b.sede_id, b.id)) AS habitaciones
         FROM bloqueos b WHERE b.id = $1`,
      [bloqueoId],
    )
  )[0];

/** Como si hubieran pasado los días: la base usa el reloj de verdad. */
export const vencer = (bloqueoId: string) =>
  consultar('UPDATE bloqueos SET hasta = $2 WHERE id = $1', [bloqueoId, dia(-1)]);

/** Los eventos de ese bloqueo o de ese grupo, con su carga, en orden. */
export const eventosDe = (id: string) =>
  consultar<{ tipo: string; carga: Record<string, unknown> }>(
    `SELECT tipo, carga FROM plataforma.outbox
      WHERE carga->>'bloqueoId' = $1 OR carga->>'grupoId' = $1 ORDER BY ocurrido_en, registrado_en`,
    [id],
  );

const foto = (): Promise<object[]> =>
  consultar(
    `${['bloqueos', 'habitaciones_apartadas', 'grupos', 'reservas', 'estadias']
      .map((t) => `SELECT to_jsonb(x)::text AS fila FROM ${t} x WHERE empresa_id = ANY($1)`)
      .join(' UNION ALL ')}
     UNION ALL SELECT id::text FROM plataforma.outbox
       WHERE empresa_id = ANY($1) AND tipo LIKE 'reservas.%' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` puede apartar, prorrogar, liberar ni vender. */
export async function sinTocar(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

/** Nadie comparte noches con lo apartado vivo, y cada bloqueo tiene habitaciones y un solo evento. */
export async function integros(): Promise<void> {
  expect(await cruces()).toBe(0);
  const mal = await consultar(
    `WITH v AS (
       SELECT b.empresa_id, b.sede_id, b.id, b.entrada, b.salida, a.habitacion_id
         FROM bloqueos b JOIN habitaciones_apartadas a
           ON (a.empresa_id, a.sede_id, a.bloqueo_id) = (b.empresa_id, b.sede_id, b.id)
        WHERE b.empresa_id = ANY($1) AND NOT a.confirmada AND NOT b.soltado AND b.hasta >= $2::date)
     SELECT 'vendida' AS mal, v.id FROM v JOIN estadias e
         ON (e.empresa_id, e.habitacion_id) = (v.empresa_id, v.habitacion_id)
      WHERE e.liberada_por IS NULL AND e.salida > v.entrada AND e.entrada < v.salida
      UNION ALL
     SELECT 'dos veces', v.id FROM v JOIN v w
         ON (w.empresa_id, w.habitacion_id) = (v.empresa_id, v.habitacion_id) AND w.id < v.id
      WHERE w.salida > v.entrada AND w.entrada < v.salida
      UNION ALL
     SELECT 'a medias', b.id FROM bloqueos b
      WHERE b.empresa_id = ANY($1) AND (
            NOT EXISTS (SELECT 1 FROM habitaciones_apartadas a
              WHERE (a.empresa_id, a.sede_id, a.bloqueo_id) = (b.empresa_id, b.sede_id, b.id))
         OR (SELECT count(*) FROM plataforma.outbox o WHERE (o.empresa_id, o.sede_id) = (b.empresa_id, b.sede_id)
               AND o.tipo = 'reservas.habitaciones-apartadas' AND o.carga->>'bloqueoId' = b.id::text) <> 1)
      UNION ALL
     SELECT 'grupo vacío', g.id FROM grupos g
      WHERE g.empresa_id = ANY($1)
        AND NOT EXISTS (SELECT 1 FROM bloqueos b WHERE (b.empresa_id, b.sede_id, b.grupo_id) = (g.empresa_id, g.sede_id, g.id))
        AND NOT EXISTS (SELECT 1 FROM reservas r WHERE (r.empresa_id, r.sede_id, r.grupo_id) = (g.empresa_id, g.sede_id, g.id))`,
    [atacadas(), dia(0)],
  );
  expect(mal).toEqual([]);
}
