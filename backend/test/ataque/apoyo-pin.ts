import { randomInt } from 'node:crypto';
import { esPinObvio } from '@gesthor/dominio';
import { inject } from 'vitest';
import { cuentaDe } from './apoyo-auditoria';
import { deDispositivo, entrarCon, type Sesion } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { aceptarNueva, claveNueva, invitar } from './apoyo-invitaciones';
import { como } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, type Respuesta } from './cliente';

/** Apoyo de los ataques a entrar con PIN (#66): personas con PIN, intentos y el estado de los frenos. */
export const ENTRAR_PIN = '/api/v1/sesion/pin';
export const PERSONAS = `${ENTRAR_PIN}/personas`;
export const MI_PIN = '/api/v1/cuenta/pin';
/** Funciones, tablas y columnas de 0024: ni en una respuesta ni en el registro. */
export const FUGA_PIN =
  /argon2id|frenos_pin|plataforma\.|hash_token|contar_intento|personas_con_pin|abrir_sesion_pin|guardar_mi_pin|plpgsql|\bat \w+ \(|node_modules/;

/** Cotizar, reservar, ver las últimas y buscar o registrar al huésped (ADR-0017, punto 8). Nada más. */
export const CON_PIN = [
  'get autorizacion-datos',
  'get calendario',
  'get disponibilidad',
  'get grupos/{grupoId}',
  'get habitaciones/estados',
  'get limpieza/mis-tareas',
  'get limpieza/reparto',
  'get mi-acceso',
  'get politicas',
  'get reservas',
  'get reservas/con-llegada',
  'get reservas/numero/{numero}',
  'get reservas/{reservaId}',
  'get reservas/{reservaId}/cambio',
  'get reservas/{reservaId}/cancelacion',
  'get reservas/{reservaId}/folio',
  'get reservas/{reservaId}/habitacion',
  'get reservas/{reservaId}/llegada',
  'get reservas/{reservaId}/llegada/hoja',
  'get sesion/yo',
  'post huespedes',
  'post huespedes/busquedas',
  'post reservas',
  'post reservas/con-llegada',
  'post reservas/{reservaId}/cancelacion',
  'post reservas/{reservaId}/folio/consumos',
  'post sesion/confirmar',
  'put habitaciones/{habitacionId}/estado',
  'put limpieza/mis-tareas/{habitacionId}/estado',
  'put limpieza/reparto',
  'put reservas/{reservaId}/estadia',
  'put reservas/{reservaId}/habitacion',
  'put reservas/{reservaId}/llegada',
  'put reservas/{reservaId}/llegada/firma',
  'put reservas/{reservaId}/salida',
];

export function pinNuevo(distintoDe?: string): string {
  for (;;) {
    const pin = String(randomInt(1_000_000)).padStart(6, '0');
    if (pin !== distintoDe && !esPinObvio(pin)) return pin;
  }
}

export interface Persona {
  /** El usuario con el que entra (sin correo). */
  readonly correo: string;
  readonly contrasena: string;
  readonly miembroId: string;
  readonly cuentaId: string;
  readonly pin: string;
}

export const definirPin = (token: string, pin: unknown, contrasena: unknown, desde = ipNueva()) =>
  pedir('PUT', MI_PIN, {
    cuerpo: { pin, contrasena },
    cabeceras: { Authorization: `Bearer ${token}` },
    desde,
  });

/** Persona de recepción nueva, por una invitación real, que creó su PIN con su contraseña. */
export async function personaConPin(
  hotel: 'hotelA' | 'hotelB' = 'hotelA',
): Promise<Persona & { sesion: Sesion }> {
  const { sedeId } = inject('entorno')[hotel];
  const inv = await invitar(await como('dueno', hotel), sedeId);
  const contrasena = claveNueva();
  const r = await aceptarNueva(inv.token, contrasena);
  const correo = r.json?.usuario as string;
  if (r.estado !== 201) throw new Error(`No se pudo aceptar: ${r.estado} ${r.texto}`);
  const [fila] = await consultar<{ id: string }>(
    `SELECT m.id FROM miembros m JOIN plataforma.usuarios u ON u.cuenta_id = m.cuenta_id
      WHERE u.usuario = $1`,
    [correo],
  );
  const miembroId = fila!.id;
  const sesion = await entrarCon({ correo, contrasena, miembroId });
  const pin = pinNuevo();
  const puesto = await definirPin(sesion.token, pin, contrasena);
  if (puesto.estado !== 204) throw new Error(`Sin PIN: ${puesto.estado} ${puesto.texto}`);
  return { correo, contrasena, miembroId, cuentaId: await cuentaDe(miembroId), pin, sesion };
}

/** POST /sesion/pin como la app, con la cookie del dispositivo; cada intento desde otra IP. */
export const conPin = (
  dispositivo: string | null,
  miembroId: unknown,
  pin: unknown,
  extra: { cookie?: string; cabeceras?: Record<string, string>; desde?: number } = {},
): Promise<Respuesta> => {
  const Cookie = [dispositivo && deDispositivo(dispositivo), extra.cookie]
    .filter(Boolean)
    .join('; ');
  return pedir('POST', ENTRAR_PIN, {
    cuerpo: { miembroId, pin },
    cabeceras: { ...deLaApp(), ...(Cookie ? { Cookie } : {}), ...extra.cabeceras },
    desde: extra.desde ?? ipNueva(),
  });
};

export async function abrirConPin(
  dispositivo: string,
  p: Pick<Persona, 'miembroId' | 'pin'>,
  cookie?: string,
): Promise<Sesion> {
  const r = await conPin(dispositivo, p.miembroId, p.pin, cookie ? { cookie } : {});
  const token = r.json?.tokenAcceso;
  if (r.estado !== 200 || typeof token !== 'string' || !r.refresh)
    throw new Error(`No se pudo entrar con PIN: ${r.estado} ${r.texto}`);
  return { token, refresh: r.refresh };
}

export const personasEn = async (cookie: string | null): Promise<Respuesta> =>
  pedir('GET', PERSONAS, {
    cabeceras: cookie === null ? {} : { Cookie: deDispositivo(cookie) },
    desde: ipNueva(),
  });

/** Los contadores, como superusuario: del dispositivo y de cada persona en él. */
export async function contadores(dispositivoId: string) {
  const [d] = await consultar<{ fallos: number }>(
    'SELECT fallos::int FROM plataforma.dispositivos WHERE id = $1',
    [dispositivoId],
  );
  const personas = await consultar<{ cuenta_id: string; fallos: number; bloqueado: boolean }>(
    `SELECT cuenta_id, fallos::int, bloqueado_en IS NOT NULL AS bloqueado
       FROM plataforma.frenos_pin WHERE dispositivo_id = $1`,
    [dispositivoId],
  );
  return { dispositivo: d?.fallos, personas };
}
export const fotoPines = (): Promise<object[]> =>
  consultar('SELECT * FROM plataforma.pines ORDER BY cuenta_id, empresa_id', []);

/** Cuántas sesiones vivas de PIN tiene la cuenta. */
export const vivasConPin = async (cuentaId: string): Promise<number> =>
  (
    await consultar<{ n: number }>(
      `SELECT count(*)::int AS n FROM plataforma.sesiones
        WHERE cuenta_id = $1 AND metodo = 'pin' AND revocada_en IS NULL`,
      [cuentaId],
    )
  )[0]!.n;

/** Borrar los dispositivos ya se lleva los PIN, sus sesiones y sus frenos. */
export { limpiarDispositivos as limpiarPines } from './apoyo-dispositivos';
