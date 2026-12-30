import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { cerrada, cerrar, conCaja, conteo } from './apoyo-caja';
import { noche, sinFuga as sinFugaCierre } from './apoyo-cierre';
import { FUGA_FOLIOS } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al informe de caja (#110): las tres rutas, sus claves exactas y la cuenta que siempre cuadra. */
export const RESUMEN = '/api/v1/informes/caja';
export const LISTA = `${RESUMEN}/turnos`;
export const fechas = (desde: string, hasta: string) => `?desde=${desde}&hasta=${hasta}`;
/** Con la noche que corre y las de antes, sin depender de la hora. */
export const SEMANA = fechas(noche(-7), noche(1));
export const unaCaja = (turnoId: string) => `${LISTA}/${turnoId}`;
/** Las tres, con una caja inventada. */
export const RUTAS = [RESUMEN + SEMANA, LISTA + SEMANA, unaCaja(randomUUID())];

/** Columnas, tablas y errores de la base: ni en una respuesta ni en el registro. */
export const FUGA_CAJAS =
  /turnos_caja|arqueos_caja|pagos_compania|turno_id|abierto_por|registrado_|anula_id|compania_id|cuenta_?id|reserva_?id|usuario_?id|concepto|\b(22P02|22008|22021|57014)\b|out of range/i;

const PERSONA = ['persona', 'miembroId', 'nombre'];
const MEDIOS = [
  ...['medios', 'medio', 'cobradoHuespedes', 'cobradoEmpresas', 'devuelto', 'anulado', 'neto'],
  ...['faltante', 'sobrante'],
];
const TURNO = [
  ...['turno', 'id', 'propia', 'base', 'abiertaEn', 'cierre', 'cerradaEn', 'cerradaPor', 'arqueo'],
  ...['esperado', 'contado', 'diferencia', 'motivo', 'anuladoDespues', 'medio', ...PERSONA],
];
const PERMITIDAS = {
  resumen: [
    ...['abiertas', 'personas', 'turnos', 'retenciones', 'empresa', 'retencion', 'cuantas'],
    ...['desde', 'companiaId', 'nit', 'razonSocial', 'anuladoDeAntes', 'vigente'],
    ...['hayMasRetenciones', ...PERSONA, ...MEDIOS],
  ],
  lista: ['turnos', 'siguiente', 'devolucionesDeQuienCobro', 'anulaciones', ...TURNO],
  detalle: [
    ...['devoluciones', 'anulaciones', 'monto', 'registradaEn', 'reserva', 'deQuienCobro'],
    ...[
      'anulada',
      'clase',
      'empresa',
      'hayMasDevoluciones',
      'hayMasAnulaciones',
      ...MEDIOS,
      ...TURNO,
    ],
  ],
};
const claves = (x: unknown): string[] =>
  typeof x !== 'object' || x === null
    ? []
    : Object.entries(x).flatMap(([k, v]) => [...(Array.isArray(x) ? [] : [k]), ...claves(v)]);

export interface Medio {
  readonly medio: string;
  readonly cobradoHuespedes: string;
  readonly cobradoEmpresas: string;
  readonly devuelto: string;
  readonly anulado: string;
  readonly neto: string;
  readonly faltante: string;
  readonly sobrante: string;
}
type Persona = { readonly miembroId: string; readonly nombre: string } | null;
export interface Turno {
  readonly id: string;
  readonly base: string;
  readonly persona: Persona;
  readonly cierre: {
    readonly arqueo: readonly Record<'medio' | 'esperado' | 'contado' | 'anuladoDespues', string>[];
  } | null;
}
export interface Resumen {
  readonly abiertas: { readonly cuantas: number; readonly desde: string | null };
  readonly anuladoDeAntes: readonly { persona: Persona; cuantas: number }[];
  readonly medios: readonly Medio[];
  readonly personas: readonly { persona: Persona; turnos: number; medios: readonly Medio[] }[];
  readonly retenciones: readonly Record<string, unknown>[];
}
export interface Lista {
  readonly turnos: readonly {
    readonly turno: Turno;
    readonly devolucionesDeQuienCobro: number;
    readonly anulaciones: number;
  }[];
  readonly siguiente: string | null;
}
export interface Detalle {
  readonly turno: Turno;
  readonly medios: readonly Medio[];
  readonly devoluciones: readonly Record<string, unknown>[];
  readonly anulaciones: readonly Record<string, unknown>[];
  readonly hayMasDevoluciones: boolean;
  readonly hayMasAnulaciones: boolean;
}

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaCierre(r, estado, muestra);
  for (const fuga of [FUGA_FOLIOS, FUGA_CAJAS]) expect(r.texto, muestra).not.toMatch(fuga);
}
/** Un rechazo: el código y el mensaje, sin una cifra de dinero ni nada de la caja. */
export function niega(r: Respuesta, estado: number, muestra: string): void {
  sinFuga(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(/\d\.00|"(medios|turnos|turno|abiertas|persona|neto)"/);
}
function leer<T>(r: Respuesta, cual: keyof typeof PERMITIDAS): T {
  sinFuga(r, 200, cual);
  expect(r.cabeceras['cache-control'], cual).toBe('no-store');
  const deMas = claves(r.json).filter((k) => !PERMITIDAS[cual].includes(k));
  expect(deMas, `${cual}: claves de más`).toEqual([]);
  return r.json as T;
}
export const resumen = async (llamar: Llamar, ruta = RESUMEN + SEMANA) =>
  leer<Resumen>(await llamar('GET', ruta), 'resumen');
export const lista = async (llamar: Llamar, ruta = LISTA + SEMANA) =>
  leer<Lista>(await llamar('GET', ruta), 'lista');
export const detalle = async (llamar: Llamar, turnoId: string) =>
  leer<Detalle>(await llamar('GET', unaCaja(turnoId)), 'detalle');
export const idsDe = (l: Lista) => l.turnos.map((t) => t.turno.id);

/** En pesos: todo lo que se guarda en una caja es entero. */
const pesos = (texto: string): bigint => BigInt(texto.replace(/\.00$/, ''));
/** Huéspedes, empresas, devuelto, anulado, neto, faltante y sobrante de ese medio. */
export const de = (medios: readonly Medio[], medio: string): string => {
  const m = medios.find((x) => x.medio === medio)!;
  return [
    ...[m.cobradoHuespedes, m.cobradoEmpresas, m.devuelto, m.anulado, m.neto],
    ...[m.faltante, m.sobrante],
  ]
    .map((x) => pesos(x))
    .join(' ');
};
/** ADR-0043, punto 12: lo que quedó de cada medio es lo esperado, sin la base, más lo anulado después de cerrar. */
export function cuadra({ turno, medios }: Pick<Detalle, 'turno' | 'medios'>): void {
  const { arqueo } = turno.cierre!;
  expect(arqueo).toHaveLength(4);
  for (const r of arqueo) {
    const base = r.medio === 'efectivo' ? pesos(turno.base) : 0n;
    const m = medios.find((x) => x.medio === r.medio)!;
    expect(pesos(m.neto), r.medio).toBe(pesos(r.esperado) - base + pesos(r.anuladoDespues));
    const cobrado = pesos(m.cobradoHuespedes) + pesos(m.cobradoEmpresas);
    expect(pesos(m.neto), r.medio).toBe(cobrado - pesos(m.devuelto) + pesos(m.anulado));
    const sobra = pesos(r.contado) - pesos(r.esperado);
    expect([pesos(m.faltante), pesos(m.sobrante)]).toEqual(sobra < 0n ? [-sobra, 0n] : [0n, sobra]);
  }
}

/** Abre con $ 50.000 y la cierra con esos montos. Devuelve su id. */
export async function cajaCerrada(llamar: Llamar, contado = conteo()): Promise<string> {
  const id = await conCaja(llamar);
  expect(cerrada(await cerrar(llamar, id, contado))).toBe(true);
  return id;
}

/** `dias` días de `alDia` cajas con 60 pagos cada una, una de cada diez reservas devuelta por quien cobró. */
export async function sembrarMes(sedeId: string, alDia: number, dias = 31): Promise<void> {
  await consultar(
    `WITH sin_disparadores AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS rol),
     t AS MATERIALIZED (
       SELECT h.*, gen_random_uuid() AS turno, m.cuenta_id AS quien, d * $3::int + k AS n,
              ($2::date - d) + time '08:00' + make_interval(mins => k) AS abierto
         FROM (SELECT empresa_id, sede_id, tipo_id, id AS habitacion FROM habitaciones WHERE sede_id = $1 LIMIT 1) h,
              LATERAL (SELECT cuenta_id FROM miembros WHERE empresa_id = h.empresa_id ORDER BY 1 LIMIT 1) m,
              generate_series(0, $4::int - 1) d, generate_series(0, $3::int - 1) k, sin_disparadores
        WHERE rol = 'replica'),
     tu AS (
       INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, abierto_en, base, cerrado_por, cerrado_en)
       SELECT empresa_id, sede_id, turno, quien, abierto AT TIME ZONE 'America/Bogota', 0, quien, now() FROM t),
     ar AS (
       INSERT INTO arqueos_caja (empresa_id, sede_id, turno_id, medio, esperado, contado)
       SELECT empresa_id, sede_id, turno, medio, valor, valor
         FROM t, (VALUES ('efectivo', 900000), ('tarjeta', 1500000), ('nequi', 1500000), ('transferencia', 1500000)) v (medio, valor)),
     po AS (
       INSERT INTO politicas_sede (empresa_id, sede_id, numero, hora_entrada, hora_salida, recibe_ninos, recibe_mascotas)
       SELECT DISTINCT empresa_id, sede_id, 1, time '15:00', time '12:00', true, false FROM t ON CONFLICT DO NOTHING),
     r AS MATERIALIZED (
       SELECT t.*, gen_random_uuid() AS reserva, i, 5000 + n * 60 + i AS numero FROM t, generate_series(1, 60) i),
     re AS (
       INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
       SELECT empresa_id, sede_id, reserva, numero, tipo_id, 1, 1 FROM r),
     e AS (
       INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id, liberada_por)
       SELECT empresa_id, sede_id, reserva, habitacion, abierto::date, abierto::date + 1, reserva, reserva FROM r)
     INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, medio, turno_id, registrado_en)
     SELECT empresa_id, sede_id, gen_random_uuid(), reserva, 'pago', 100000,
            (ARRAY['efectivo', 'tarjeta', 'nequi', 'transferencia'])[1 + i % 4], turno,
            abierto AT TIME ZONE 'America/Bogota' FROM r
      UNION ALL
     SELECT empresa_id, sede_id, gen_random_uuid(), reserva, 'pago', -100000, 'efectivo', turno,
            (abierto + interval '1 hour') AT TIME ZONE 'America/Bogota' FROM r WHERE i % 10 = 0`,
    [sedeId, noche(0), alDia, dias],
  );
  // Con estadísticas de antes de sembrar, los informes y hasta la limpieza recorrerían las tablas enteras por cada fila.
  await consultar(
    'ANALYZE reservas, estadias, movimientos_folio, turnos_caja, arqueos_caja, politicas_sede',
    [],
  );
}
