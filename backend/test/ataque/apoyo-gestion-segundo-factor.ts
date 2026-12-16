import { inject } from 'vitest';
import {
  administradoraInscrita,
  type CuentaInscrita,
  codigoApp,
  desafioDe,
  enBase,
  entrarCon,
  olvidarPaso,
  verificar,
} from './apoyo-segundo-factor';
import { conCookie, deLaApp, ipNueva, pedir, type Respuesta } from './cliente';
import { codigoVigente } from './segundo-factor-sembrado';

/** Apoyo de los ataques a gestionar la verificación en dos pasos (#176). */
export const RUTA_ESTADO = '/api/v1/cuenta/segundo-factor';
export const RUTA_CODIGOS = `${RUTA_ESTADO}/codigos`;
export const RUTA_CAMBIO = `${RUTA_ESTADO}/cambio`;
export const RUTA_CONFIRMAR = `${RUTA_ESTADO}/cambio/confirmar`;
export const rutaRestablecer = (miembroId: string) =>
  `/api/v1/equipo/${miembroId}/segundo-factor/restablecer`;

/** Llama con el token en la cabecera (como la app), desde una IP nueva salvo que se diga. */
export const conToken = (
  token: string,
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
  extra: { crudo?: string; sede?: string; desde?: number } = {},
): Promise<Respuesta> =>
  pedir(metodo, ruta, {
    ...(extra.crudo === undefined ? { cuerpo } : { crudo: extra.crudo }),
    cabeceras: {
      Authorization: `Bearer ${token}`,
      ...(extra.sede ? { 'X-Gesthor-Sede': extra.sede } : {}),
    },
    desde: extra.desde ?? ipNueva(),
  });

export interface SesionAbierta {
  readonly token: string;
  readonly refresh: string;
}

/** Entra con contraseña y el código del paso actual (olvidando antes el último usado). */
export async function entrarConCodigo(c: CuentaInscrita): Promise<SesionAbierta> {
  await olvidarPaso(c.cuentaId);
  const { desafio } = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
  const r = await verificar({ desafio, codigo: codigoApp(c.secreto) });
  const token = r.json?.tokenAcceso;
  if (r.estado !== 200 || typeof token !== 'string' || !r.refresh) {
    throw new Error(`No se pudo entrar: ${r.estado} ${r.texto}`);
  }
  return { token, refresh: r.refresh };
}

/** Administradora nueva del hotel A con la app conectada y una sesión abierta (la "sesión robada"). */
export async function administradoraConSesion() {
  const cuenta = await administradoraInscrita();
  return { cuenta, sesion: await entrarConCodigo(cuenta) };
}

/** Contraseña y el código de la app un paso adelante: el actual ya se usó al entrar. */
export const credencialesApp = (c: CuentaInscrita, desplazamiento = 1) => ({
  contrasena: c.contrasena,
  codigo: codigoApp(c.secreto, desplazamiento),
});

/** Contraseña y código vigente del dueño sembrado (olvida antes su último paso y su freno). */
export async function credencialesDueno(hotel: 'hotelA' | 'hotelB') {
  const d = inject('entorno')[hotel];
  return {
    contrasena: d.contrasena,
    codigo: await codigoVigente(d.miembroId, d.secretoTotp ?? ''),
  };
}

/** El id de miembro de una cuenta en el hotel A (lo que el dueño ve en Equipo). */
export async function miembroDe(cuentaId: string): Promise<string> {
  const [fila] = await enBase<{ id: string }>(
    'SELECT id FROM miembros WHERE cuenta_id = $1 AND empresa_id = $2',
    [cuentaId, inject('entorno').hotelA.empresaId],
  );
  if (!fila) throw new Error('Sin miembro');
  return fila.id;
}

/** La sesión sigue viva si su token pasa la guarda y su refresh renueva. */
export async function sigueViva(s: SesionAbierta): Promise<{ token: number; refresh: number }> {
  const yo = await conToken(s.token, 'GET', '/api/v1/sesion/yo');
  const renovada = await pedir('POST', '/api/v1/sesion/renovar', {
    cabeceras: { ...deLaApp(), ...conCookie(s.refresh) },
    desde: ipNueva(),
  });
  return { token: yo.estado, refresh: renovada.estado };
}
