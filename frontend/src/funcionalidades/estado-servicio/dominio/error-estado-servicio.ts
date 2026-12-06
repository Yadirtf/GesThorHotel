import { crearErrorDominio, type ErrorDominio } from '@/compartido/dominio/error-dominio';

export type CodigoErrorEstadoServicio =
  'servicio-inalcanzable' | 'servicio-con-error' | 'respuesta-invalida';

export type ErrorEstadoServicio = ErrorDominio<CodigoErrorEstadoServicio>;

export const erroresEstadoServicio = {
  inalcanzable: (): ErrorEstadoServicio =>
    crearErrorDominio(
      'servicio-inalcanzable',
      'No pudimos conectar con el servicio. Revisa tu conexión e inténtalo de nuevo.',
    ),
  tiempoAgotado: (): ErrorEstadoServicio =>
    crearErrorDominio('servicio-inalcanzable', 'El servicio tardó demasiado en responder.'),
  conError: (estadoHttp: number): ErrorEstadoServicio =>
    crearErrorDominio(
      'servicio-con-error',
      `El servicio respondió con un error (código ${estadoHttp}).`,
    ),
  respuestaInvalida: (): ErrorEstadoServicio =>
    crearErrorDominio('respuesta-invalida', 'El servicio respondió con un formato inesperado.'),
};
