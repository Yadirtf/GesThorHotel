import type { TextosBloqueo } from './con-autorizacion';

/** Mientras no haya texto que leerle, no se puede guardar por cuál empresa viene. */
export const BLOQUEO_COMPANIA: TextosBloqueo = {
  cerrado: 'Aún no puedes asociar su empresa',
  porQueCerrado: 'Estamos terminando de revisar el texto de autorización.',
  antesDe: 'asociar su empresa',
};
