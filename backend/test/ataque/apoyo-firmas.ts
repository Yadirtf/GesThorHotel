import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { atacadas } from './apoyo-cambios';
import { consultar } from './apoyo-habitaciones';
import { type Leido, limpiarHuespedes, sembrarFicha } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import {
  alojada,
  entraHoy,
  limpiarLlegadas,
  niega as niegaLlegada,
  rutaLlegada,
  sinFuga as sinFugaLlegadas,
} from './apoyo-llegadas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a la firma de llegada (#98, ADR-0032): quién puede firmar, pedidos legítimos y lo guardado. */
export const CUBRE_FIRMA = '2026-12-25';
export const APELLIDO = 'Zzkinqui';

/** Lo de 0054 y del cifrado: ni en una respuesta ni en el registro. */
export const FUGA_FIRMAS =
  /firmas_?llegada|firma_de_quien|autorizaciones_huesped|cifrado|registrada_en|version_texto|no la autoriz|bytea|aes-|gesthor[:/](firma|hoja)/i;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaLlegadas(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_FIRMAS);
  expect(r.cabeceras['cache-control'], muestra).toBe('no-store');
}
/** 409 con ese código, el mensaje y nada más. */
export function niega(r: Respuesta, codigo: string, muestra = codigo): void {
  sinFuga(r, 409, muestra);
  niegaLlegada(r, codigo, muestra);
}
export function noHay(r: Respuesta, muestra: string, codigo = 'firma.no_encontrada'): void {
  sinFuga(r, 404, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
  expect(Object.keys(r.json!).sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
}

/** Un dibujo que se ve, distinto por `n`. */
export const trazo = (n = 0) => ({
  tipo: 'trazo',
  trazos: [
    [100, 250, 150, 240, 200, 260, 250, 230, 300, 270, 351 + n, 220],
    [500, 100, 520, 400],
  ],
});
export const porNombre = (nombre: unknown) => ({ tipo: 'nombre', nombre });

export const hoja = (llamar: Llamar, id: string) => llamar('GET', `${rutaLlegada(id)}/hoja`);
export const firmar = (llamar: Llamar, id: string, cuerpo: unknown) =>
  llamar('PUT', `${rutaLlegada(id)}/firma`, cuerpo);
export const verFirma = (llamar: Llamar, id: string, llegadaId: unknown) =>
  llamar('POST', `${rutaLlegada(id)}/firma/ver`, { llegadaId });

export interface HojaVista {
  readonly huesped: string;
  readonly habitacion: string;
  readonly salida: string;
}
export interface PorFirmar {
  readonly id: string;
  readonly llegadaId: string;
  readonly huespedId: string;
}
/** La siguiente decisión del huésped, directo en la base: hoy la API no ofrece el texto que nombra la firma. */
export const decidir = (huespedId: string, decision = 'otorgada', version = CUBRE_FIRMA) =>
  consultar(
    `INSERT INTO autorizaciones_huesped
       (empresa_id, huesped_id, numero, decision, version_texto, responsable, canal, tomada_por)
     SELECT empresa_id, huesped_id, numero + 1, $2, $3, responsable, canal, tomada_por
       FROM autorizaciones_huesped WHERE huesped_id = $1 ORDER BY numero DESC LIMIT 1`,
    [huespedId, decision, version],
  );
/** Alguien del hotel, con ese nombre, que aceptó el texto que nombra la firma. */
export async function quienFirma(
  leido: Leido,
  nombres = 'Anaqx',
  hotel: 'hotelA' | 'hotelB' = 'hotelA',
): Promise<string> {
  const { huespedId } = await sembrarFicha(hotel, leido);
  await consultar('UPDATE huespedes SET nombres = $2, apellidos = $3 WHERE id = $1', [
    ...[huespedId, nombres, APELLIDO],
  ]);
  await decidir(huespedId);
  return huespedId;
}
/** Una reserva de hoy en esa habitación, con ese huésped ya alojado. */
export async function alojado(
  llamar: Llamar,
  tipoId: string,
  habitacionId: string,
  huespedId: string,
): Promise<PorFirmar> {
  const id = await entraHoy(llamar, tipoId, habitacionId);
  return { id, huespedId, llegadaId: await alojada(llamar, id, { huespedId }) };
}
/** La hoja que se le muestra, con el pedido para firmarla. */
export async function pedidoDe(llamar: Llamar, a: PorFirmar, firma: unknown = trazo()) {
  const r = await hoja(llamar, a.id);
  sinFuga(r, 200, 'hoja');
  const { porFirmar } = r.json as { porFirmar: { huella: string; hoja: HojaVista } | null };
  if (!porFirmar) throw new Error(`No se puede firmar: ${r.texto}`);
  const cuerpo = { llegadaId: a.llegadaId, huella: porFirmar.huella, firma };
  return { cuerpo, hoja: porFirmar.hoja };
}
/** La firma (falla la prueba si no da 200) y devuelve lo que se mostró y lo pedido. */
export async function firmada(llamar: Llamar, a: PorFirmar, firma: unknown = trazo()) {
  const p = await pedidoDe(llamar, a, firma);
  const r = await firmar(llamar, a.id, p.cuerpo);
  sinFuga(r, 200, 'firmar');
  return { ...p, en: r.json!.en as string };
}

interface Evento {
  readonly tipo: string;
  readonly usuario: string;
  readonly carga: Record<string, unknown>;
}
/** Los eventos de firma de esa reserva, en orden. */
export const eventosDeFirma = (id: string) =>
  consultar<Evento>(
    `SELECT tipo, usuario_id AS usuario, carga::jsonb AS carga FROM plataforma.outbox
      WHERE carga->>'reservaId' = $1 AND tipo LIKE 'reservas.%firma%' ORDER BY registrado_en`,
    [id],
  );
export const cuantasFirmas = async (llegadaId: string): Promise<number> =>
  (await consultar('SELECT 1 FROM firmas_llegada WHERE llegada_id = $1', [llegadaId])).length;

const foto = () =>
  consultar(
    `SELECT to_jsonb(f)::text AS fila FROM firmas_llegada f WHERE empresa_id = ANY($1)
      UNION ALL SELECT id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo LIKE 'reservas.%firma%' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` firma, cambia una firma ni deja constancia de haberla visto. */
export async function sinFirmar(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

/** Un token de la misma persona en otra sede de su hotel: la misma cuenta con rol en las dos. */
export const conRolEn = (miembroId: string, sedeId: string) =>
  consultar(
    `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')`,
    [inject('entorno').hotelA.empresaId, miembroId, sedeId],
  );
export const inventada = () => ({
  llegadaId: randomUUID(),
  huella: '0'.repeat(64),
  firma: trazo(),
});

export async function limpiarFirmas(): Promise<void> {
  await limpiarLlegadas();
  await limpiarHuespedes();
}
