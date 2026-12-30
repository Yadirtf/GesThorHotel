import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { consultar } from './apoyo-habitaciones';
import { duenaDeHotelNuevo, type Hotel, hotelDe } from './apoyo-hotel-nuevo';
import type { Llamar } from './apoyo-invitaciones';
import { enviar } from './apoyo-oferta';
import { codigoApp, olvidarPaso } from './apoyo-segundo-factor';
import { ipNueva, pedir, type Respuesta } from './cliente';

/** Apoyo de los ataques a entrar como el hotel para dar soporte (#118, ADR-0044). */
export const SOPORTE = '/api/v1/consola/soporte';
export const CIERRE = `${SOPORTE}/cierre`;
export const MOTIVO = 'La caja no cuadra desde ayer';

export interface Operador {
  readonly token: string;
  readonly cuentaId: string;
  readonly contrasena: string;
  readonly secreto: Buffer;
  readonly hotel: Hotel;
}
/** Alguien con hotel propio, contraseña y código; con `nombrado`, además operador. Sus topes son solo suyos. */
export async function persona(nombrado = true): Promise<Operador> {
  const p = await duenaDeHotelNuevo();
  if (nombrado) {
    await consultar('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [p.cuentaId]);
  }
  return { ...p, hotel: hotelDe(p.token) };
}

/** El pedido legítimo, con un código que todavía no se ha usado. */
export async function pedidoDe(
  op: Operador,
  hotelId: string,
  cambios: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  await olvidarPaso(op.cuentaId);
  const { contrasena, secreto } = op;
  return { hotelId, motivo: MOTIVO, contrasena, codigo: codigoApp(secreto), ...cambios };
}
export const abrir = async (op: Operador, hotelId: string, cambios = {}): Promise<Respuesta> =>
  enviar(op.token, 'POST', SOPORTE, await pedidoDe(op, hotelId, cambios));
/** Sin `accesoId`, el que esté abierto. */
export const cerrar = (token: string, accesoId: string | null = null): Promise<Respuesta> =>
  enviar(token, 'POST', CIERRE, { accesoId });

/** Entra a ese hotel (falla la prueba si no da 200) y devuelve cómo pedir con el token de soporte. */
export async function visita(op: Operador, { empresaId, sedeId }: Hotel) {
  const r = await abrir(op, empresaId);
  if (r.estado !== 200) throw new Error(`No se pudo entrar: ${r.estado} ${r.texto}`);
  const token = r.json!.tokenAcceso as string;
  return { token, llamar: conTokenEn(token, sedeId), respuesta: r };
}
export const conTokenEn = (token: string, sedeId: string): Llamar => {
  const desde = ipNueva();
  return (metodo, ruta, cuerpo) =>
    pedir(metodo, ruta, {
      cuerpo,
      desde,
      cabeceras: { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': sedeId },
    });
};
export const accesoDe = (token: string): string =>
  (JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as { sid: string }).sid;

/** Todas las rutas del contrato, para que una nueva se ataque sola. */
export function rutasDelContrato(): { metodo: string; plantilla: string }[] {
  const { paths } = JSON.parse(readFileSync(join(__dirname, '../../openapi.json'), 'utf8')) as {
    paths: Record<string, Record<string, unknown>>;
  };
  return Object.entries(paths).flatMap(([plantilla, verbos]) =>
    Object.keys(verbos).map((metodo) => ({ metodo: metodo.toUpperCase(), plantilla })),
  );
}
export const conIds = (plantilla: string, ids: Record<string, string> = {}): string =>
  plantilla.replace(/\{(\w+)\}/g, (_, nombre: string) => ids[nombre] ?? randomUUID());

/** Lo que el hotel ve en su registro, en orden. */
export const registroDe = (hotelId: string) =>
  consultar<{ tipo: string; carga: Record<string, string>; usuario_id: string }>(
    `SELECT tipo, carga, usuario_id FROM plataforma.outbox
      WHERE empresa_id = $1 AND tipo LIKE 'identidad.soporte-%' ORDER BY ocurrido_en, tipo`,
    [hotelId],
  );
/** Fuera los operadores y los hoteles de estas pruebas de la lista de clientes, que otros archivos cuentan. */
export async function limpiarSoporte(personas: readonly Operador[]): Promise<void> {
  await consultar('DELETE FROM plataforma.operadores WHERE cuenta_id = ANY($1)', [
    personas.map((p) => p.cuentaId),
  ]);
  await consultar('DELETE FROM plataforma.nits_registrados WHERE empresa_id = ANY($1)', [
    personas.map((p) => p.hotel.empresaId),
  ]);
}
