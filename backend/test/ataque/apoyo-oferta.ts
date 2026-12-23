import { randomUUID } from 'node:crypto';
import { inject } from 'vitest';
import { cuentaDe } from './apoyo-auditoria';
import { entrarCon, type Sesion } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import type { Credencial } from './contexto';
import { ipNueva, pedir, type Respuesta } from './cliente';

/** Apoyo de los ataques a los planes y precios (#219, ADR-0020): nombrar operadores, editar, publicar y mirar la base. */
export const OFERTA = '/api/v1/oferta';
export const CONSOLA = '/api/v1/consola/oferta';
export const BORRADOR = `${CONSOLA}/borrador`;
export const PUBLICACIONES = `${CONSOLA}/publicaciones`;

/** Funciones, tablas y columnas de 0031: ni en una respuesta ni en el registro. */
export const FUGA_OFERTA =
  /plataforma\.|operador_vigente|guardar_oferta|publicar_oferta|publicada_por|precio_habitacion|plpgsql|out of range|22P0|\b23514\b|\b42501\b/;

/** Un plan que se puede publicar: solo el núcleo. */
export const plan = (cambios: Record<string, unknown> = {}) => ({
  planId: randomUUID() as string,
  nombre: `Plan ${randomUUID().slice(0, 8)}`,
  frase: 'Todo para recibir huéspedes',
  precioHabitacion: '6000',
  minimoSede: '99000',
  modulos: [] as unknown,
  recomendado: false,
  ...cambios,
});

export const enviar = (
  token: string | null,
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
  cabeceras: Record<string, string> = {},
): Promise<Respuesta> =>
  pedir(metodo, ruta, {
    cuerpo,
    cabeceras: { ...(token === null ? {} : { Authorization: `Bearer ${token}` }), ...cabeceras },
    desde: ipNueva(),
  });
export const guardar = (token: string, cuerpo: unknown) => enviar(token, 'PUT', BORRADOR, cuerpo);
export const publicar = (token: string, revision: unknown) =>
  enviar(token, 'POST', PUBLICACIONES, { revision });
export const publica = (ruta = OFERTA, cabeceras: Record<string, string> = {}) =>
  pedir('GET', ruta, { cabeceras, desde: ipNueva() });

/** Nombra operadora a la cuenta, a mano como en producción. */
export async function nombrar(c: Credencial): Promise<string> {
  const cuentaId = await cuentaDe(c.miembroId);
  await consultar(
    'INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1) ON CONFLICT DO NOTHING',
    [cuentaId],
  );
  return cuentaId;
}
export const quitarOperadores = () => consultar('DELETE FROM plataforma.operadores', []);

/** Nombra a la persona y entra con contraseña y código. */
export async function operador(c: Credencial): Promise<Sesion & { cuentaId: string }> {
  const cuentaId = await nombrar(c);
  return { ...(await entrarCon(c)), cuentaId };
}

export async function revisionActual(): Promise<number> {
  const [fila] = await consultar<{ revision: number }>(
    'SELECT revision FROM plataforma.ofertas WHERE numero = 0',
    [],
  );
  return fila!.revision;
}

/** Guarda esos planes (falla la prueba si no da 200) y devuelve la revisión nueva. */
export async function dejarBorrador(token: string, planes: unknown[] = [plan()]): Promise<number> {
  const r = await guardar(token, { revision: await revisionActual(), planes, sueltos: [] });
  if (r.estado !== 200) throw new Error(`No se guardó: ${r.estado} ${r.texto}`);
  return r.json?.revision as number;
}

/** Todas las ofertas, borrador incluido, como superusuario, para comparar antes y después de atacar. */
export const fotoOfertas = (): Promise<object[]> =>
  consultar(
    `SELECT to_jsonb(o)::text AS oferta,
            (SELECT jsonb_agg(to_jsonb(p) ORDER BY orden)::text FROM plataforma.oferta_planes p WHERE p.numero = o.numero) AS planes,
            (SELECT jsonb_agg(to_jsonb(s) ORDER BY modulo)::text FROM plataforma.oferta_sueltos s WHERE s.numero = o.numero) AS sueltos
       FROM plataforma.ofertas o ORDER BY numero`,
    [],
  );

export const sedeA = () => ({ 'X-Gesthor-Sede': inject('entorno').hotelA.sedeId });
