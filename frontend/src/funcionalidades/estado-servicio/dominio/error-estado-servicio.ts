import { errorDominio, type ErrorDominio } from '@gesthor/dominio';

export type CodigoErrorEstadoServicio =
  'servicio-inalcanzable' | 'servicio-con-error' | 'respuesta-invalida';

export type ErrorEstadoServicio = ErrorDominio<CodigoErrorEstadoServicio>;

export const erroresEstadoServicio = {
  inalcanzable: (): ErrorEstadoServicio =>
    errorDominio(
      'servicio-inalcanzable',
      'No pudimos conectar con el servicio. Revisa tu conexión e inténtalo de nuevo.',
    ),
  tiempoAgotado: (): ErrorEstadoServicio =>
    errorDominio('servicio-inalcanzable', 'El servicio tardó demasiado en responder.'),
  conError: (estadoHttp: number): ErrorEstadoServicio =>
    errorDominio(
      'servicio-con-error',
      `El servicio respondió con un error (código ${estadoHttp}).`,
    ),
  respuestaInvalida: (): ErrorEstadoServicio =>
    errorDominio('respuesta-invalida', 'El servicio respondió con un formato inesperado.'),
};
