import { randomInt, randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { consultar, limpio } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { como } from './apoyo-sedes';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al perfil del huésped (#72): datos sintéticos, siembra y foto de la base. */
export const HUESPEDES = '/api/v1/huespedes';
export const BUSQUEDAS = `${HUESPEDES}/busquedas`;
export const TEXTO = '/api/v1/autorizacion-datos';
export const CONTACTO = `${TEXTO}/contacto`;
type Hotel = 'hotelA' | 'hotelB';

export const cedula = (): string => String(randomInt(1_100_000_000, 1_999_999_999));
export const celular = (): string => `3${randomInt(100_000_000, 999_999_999)}`;
/** Un carácter invisible escrito por su código, para que se vea en la prueba. */
export const letra = (...puntos: number[]): string => String.fromCodePoint(...puntos);

export interface Leido {
  readonly versionTexto: string;
  readonly responsable: number;
  readonly canal: string;
}
/** Pone un contacto nuevo como dueño y devuelve lo que se le leería al huésped. */
export async function ponerContacto(hotel: Hotel): Promise<Leido> {
  const dueno = await como('dueno', hotel);
  const contacto = { correo: `datos-${randomUUID()}@hotel.test`, telefono: celular() };
  const r = await dueno('PUT', CONTACTO, contacto);
  limpio(r, 200, 'contacto');
  const { responsable } = r.json!.contacto as { responsable: number };
  return { versionTexto: String(r.json!.versionTexto), responsable, canal: 'presencial' };
}

export const ficha = (autorizacion: Leido, cambios: Record<string, unknown> = {}) => ({
  huespedId: randomUUID() as string,
  nombres: 'Persona Sintética',
  apellidos: 'De Prueba' as string | null,
  telefono: celular() as string | null,
  documento: { tipo: 'cc', numero: cedula() } as { tipo: string; numero: string } | null,
  autorizacion,
  ...cambios,
});
export type Ficha = ReturnType<typeof ficha>;

/** Una ficha con documento creada por la API. */
export async function registrar(llamar: Llamar, autorizacion: Leido, cambios = {}): Promise<Ficha> {
  const f = ficha(autorizacion, cambios);
  limpio(await llamar('POST', HUESPEDES, f), 201, 'registrar');
  return f;
}

/** Una ficha solo con celular directo en la base: registrar por la API gasta el tope de la cuenta. */
export async function sembrarFicha(hotel: Hotel, { responsable, versionTexto }: Leido) {
  const { empresaId, miembroId } = inject('entorno')[hotel];
  const huespedId = randomUUID();
  const telefono = celular();
  await consultar(
    `INSERT INTO huespedes (empresa_id, id, nombres, telefono) VALUES ($1, $2, 'Sembrada', $3)`,
    [empresaId, huespedId, `+57${telefono}`],
  );
  await consultar(
    `INSERT INTO autorizaciones_huesped
       (empresa_id, huesped_id, numero, decision, version_texto, responsable, canal, tomada_por)
     VALUES ($1, $2, 1, 'otorgada', $3, $4, 'presencial', $5)`,
    [empresaId, huespedId, versionTexto, responsable, miembroId],
  );
  return { huespedId, telefono };
}

/** Todo lo de huéspedes de una empresa, como superusuario, para comparar antes y después de atacar. */
export async function fotoHuespedes(hotel: Hotel): Promise<unknown> {
  const filas = ['responsables_datos', 'huespedes', 'autorizaciones_huesped'].map(
    (t) => `(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]')
               FROM ${t} t WHERE empresa_id = $1) AS ${t}`,
  );
  const { empresaId } = inject('entorno')[hotel];
  return (await consultar(`SELECT ${filas.join(', ')}`, [empresaId]))[0];
}

export const ruta = (huespedId: string, resto = ''): string => `${HUESPEDES}/${huespedId}${resto}`;
export const buscar = (llamar: Llamar, texto: string): Promise<Respuesta> =>
  llamar('POST', BUSQUEDAS, { texto });
export const idsDe = (r: Respuesta): string[] =>
  ((r.json?.huespedes ?? []) as { huespedId: string }[]).map((h) => h.huespedId);

export const revocar = (llamar: Llamar, huespedId: string): Promise<Respuesta> =>
  llamar('POST', ruta(huespedId, '/autorizaciones'), {
    decision: 'revocada',
    canal: 'telefono',
  });

/** La versión del texto que no nombra la empresa o agencia (#92). Hoy la API ya no la acepta: se siembra por SQL. */
export const TEXTO_ANTERIOR = '2026-12-22';
/** Pone la empresa por la que viene el huésped, o la quita con null (#92). */
export const asociar = (
  llamar: Llamar,
  huespedId: string,
  companiaId: unknown,
  version: unknown = 1,
): Promise<Respuesta> => llamar('PUT', ruta(huespedId, '/compania'), { companiaId, version });
/** Lo guardado sin pasar por la API: la empresa, la versión y cuántas decisiones hay. */
export const asociadaEnBase = async (huespedId: string) =>
  (
    await consultar<{ compania: string | null; version: number; decisiones: number }>(
      `SELECT compania_id AS compania, version, (SELECT count(*)::int FROM autorizaciones_huesped a
         WHERE a.empresa_id = h.empresa_id AND a.huesped_id = h.id) AS decisiones
         FROM huespedes h WHERE id = $1`,
      [huespedId],
    )
  )[0]!;
/** La siembra como si la hubieran puesto antes, sin gastar topes ni dejar eventos. */
export const sembrarAsociada = (huespedId: string, companiaId: string) =>
  consultar('UPDATE huespedes SET compania_id = $2 WHERE id = $1', [huespedId, companiaId]);

/** Los eventos que dejó una ficha, completos. */
export const eventosDeFicha = (huespedId: string) =>
  consultar<{ tipo: string; todo: string }>(
    'SELECT tipo, to_jsonb(o)::text AS todo FROM plataforma.outbox o WHERE carga::text LIKE $1',
    [`%${huespedId}%`],
  );

/** Quita lo que dejaron estas pruebas: los demás archivos usan los mismos hoteles. */
export async function limpiarHuespedes(): Promise<void> {
  const { hotelA, hotelB } = inject('entorno');
  for (const tabla of ['autorizaciones_huesped', 'huespedes', 'responsables_datos']) {
    await consultar(`DELETE FROM ${tabla} WHERE empresa_id = ANY($1)`, [
      [hotelA.empresaId, hotelB.empresaId],
    ]);
  }
}

/** Con el mismo estado y el mismo cuerpo no se distingue uno de otro. */
export function iguales(r: Respuesta, referencia: Respuesta, muestra: string): void {
  expect([r.estado, r.json], muestra).toEqual([referencia.estado, referencia.json]);
}
