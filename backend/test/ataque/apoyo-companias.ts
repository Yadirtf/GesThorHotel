import { randomInt, randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { sinFuga as sinFugaTarifas } from './apoyo-tarifas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a las empresas y agencias (#92): cuerpos legítimos, siembra y foto de la base. */
export const COMPANIAS = '/api/v1/companias';
export const BUSQUEDAS = `${COMPANIAS}/busquedas`;
/** Para elegir la de un huésped: solo nombre y NIT. */
export const OPCIONES = `${COMPANIAS}/opciones`;

/** Columnas, restricciones y funciones de 0042 y 0046, y códigos de PostgreSQL: ni en una respuesta ni en el registro. */
export const FUGA_COMPANIAS =
  /companias_(pkey|nit|razon|correo|telefono|contacto|plazo|cupo|version|por_nombre|empresa)|(?<!compania\.)razon_social|compania_id|huespedes_compania|plazo_dias|nombre_busqueda|nombre_para_buscar|app_empresa_id|empresaId|empresa_id|\b2350\d\b|\b23514\b|\b42501\b|22P0\d|\b22003\b|\b54000\b|index row|check constraint|syntax error/;

/** Una base de NIT válida que nadie más usa. */
export const nitNuevo = (): string => String(randomInt(100_000_000, 1_000_000_000));

export const compania = (cambios: Record<string, unknown> = {}) => ({
  companiaId: randomUUID() as string,
  nit: nitNuevo() as unknown,
  razonSocial: `Agencia ${randomUUID().slice(0, 8)}` as unknown,
  correo: `pagos-${randomUUID().slice(0, 8)}@agencia.test` as unknown,
  telefono: '3001234567' as unknown,
  // Fiar solo lo decide el dueño (#101): así también la registra un administrador.
  credito: null as unknown,
  ...cambios,
});
export type CompaniaPedida = ReturnType<typeof compania>;
export const rutaDe = (id: string): string => `${COMPANIAS}/${id}`;
export const archivar = (id: string): string => `${rutaDe(id)}/archivar`;
export const reactivar = (id: string): string => `${rutaDe(id)}/reactivar`;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaTarifas(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_COMPANIAS);
}

/** Registra la compañía por la API (falla la prueba si no da 201) y devuelve lo que se pidió. */
export async function conCompania(llamar: Llamar, cambios: Record<string, unknown> = {}) {
  const c = compania(cambios);
  sinFuga(await llamar('POST', COMPANIAS, c), 201, 'registrar compañía');
  return c;
}

export const buscar = (llamar: Llamar, texto: unknown = '', archivadas: unknown = false) =>
  llamar('POST', BUSQUEDAS, { texto, archivadas });

/** Los ids que devolvió la búsqueda (falla la prueba si no da 200). */
export async function hallados(llamar: Llamar, texto = '', archivadas = false): Promise<string[]> {
  const r = await buscar(llamar, texto, archivadas);
  sinFuga(r, 200, texto.slice(0, 60));
  return (r.json!.companias as { companiaId: string }[]).map((c) => c.companiaId);
}

export interface Fila {
  readonly empresa_id: string;
  readonly id: string;
  readonly nit: string;
  readonly razon_social: string;
  readonly correo: string | null;
  readonly telefono: string | null;
  readonly plazo_dias: number | null;
  readonly cupo: string | null;
  readonly archivada: boolean;
  readonly version: number;
}
const ambos = () => [inject('entorno').hotelA.empresaId, inject('entorno').hotelB.empresaId];

/** Las compañías de los dos hoteles, como superusuario (sin RLS). */
export const companiasEnBase = (): Promise<Fila[]> =>
  consultar<Fila>('SELECT * FROM companias WHERE empresa_id = ANY($1) ORDER BY empresa_id, id', [
    ambos(),
  ]);
export const filaDe = async (id: string): Promise<Fila> =>
  (await companiasEnBase()).find((f) => f.id === id)!;

/** Los hechos de una compañía, en orden, con su carga completa. */
export const hechosDe = (id: string) =>
  consultar<{ tipo: string; carga: Record<string, unknown>; texto: string }>(
    `SELECT tipo, carga, carga::text AS texto FROM plataforma.outbox
      WHERE tipo LIKE 'companias.%' AND carga->>'companiaId' = $1 ORDER BY ocurrido_en`,
    [id],
  );

/** Nada de lo que intente `trabajo` puede cambiar las compañías ni dejar un hecho. */
export async function sinTocar(trabajo: () => Promise<void>): Promise<void> {
  const foto = async () => [
    await companiasEnBase(),
    await consultar("SELECT id FROM plataforma.outbox WHERE tipo LIKE 'companias.%'", []).then(
      (f) => f.length,
    ),
  ];
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

/** Siembra `n` directo en la base, para llegar cerca de un tope sin cientos de llamadas. */
export const rellenar = (empresaId: string, n: number, archivada = false) =>
  consultar(
    `INSERT INTO companias (empresa_id, id, nit, razon_social, correo, archivada)
     SELECT $1::uuid, gen_random_uuid(), (100000 + g)::text, 'Relleno ' || g, 'relleno@agencia.test', $3
       FROM generate_series(1, $2::int) g`,
    [empresaId, n, archivada],
  );

/** Lo que deben apunta a ellas sin cascada (#101): se va antes. */
export async function vaciarCompanias(): Promise<void> {
  await consultar('DELETE FROM pagos_compania WHERE empresa_id = ANY($1)', [ambos()]);
  await consultar('DELETE FROM traslados_folio WHERE empresa_id = ANY($1)', [ambos()]);
  await consultar('DELETE FROM companias WHERE empresa_id = ANY($1)', [ambos()]);
}

export const muestra = (valor: unknown): string =>
  JSON.stringify(valor)?.slice(0, 120) ?? 'undefined';
