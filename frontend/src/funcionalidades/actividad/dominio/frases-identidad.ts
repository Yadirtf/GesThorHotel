import { type Contar, fijo, persona } from './verbos';

/** Entrar, la verificación en dos pasos, los dispositivos compartidos y el PIN. */
export const DE_LA_IDENTIDAD = {
  'identidad.sesion-abierta': fijo('entró a la app'),
  'identidad.sesion-cerrada': fijo('salió de la app'),
  'identidad.sesion-reusada': fijo('tuvo una sesión sospechosa y la cerramos'),
  'identidad.segundo-factor-activado': fijo('activó su verificación en dos pasos'),
  'identidad.segundo-factor-bloqueado': fijo('quedó en pausa por varios códigos equivocados'),
  'identidad.segundo-factor-cambiado': fijo('cambió el celular de su verificación'),
  'identidad.segundo-factor-restablecido': persona('restableció la verificación', 'de'),
  'identidad.codigo-recuperacion-usado': fijo('entró con un código de recuperación'),
  'identidad.codigos-recuperacion-regenerados': fijo('generó nuevos códigos de recuperación'),
  'identidad.dispositivo-inscrito': ({ referencia }) =>
    `marcó ${referencia ? `«${referencia}»` : 'un dispositivo'} como dispositivo compartido`,
  'identidad.dispositivo-revocado': ({ referencia }) =>
    `quitó ${referencia ? `«${referencia}»` : 'un dispositivo'} de los dispositivos compartidos`,
  'identidad.pin-definido': fijo('creó o cambió su PIN'),
  'identidad.pin-quitado': fijo('quitó su PIN'),
  'identidad.pin-bloqueado': ({ referencia }) =>
    `falló cinco veces su PIN${referencia ? ` en «${referencia}»` : ''} y deberá usar su contraseña`,
  'identidad.pin-agotado': fijo('agotó los intentos de PIN de un dispositivo compartido'),
} satisfies Record<string, Contar>;
