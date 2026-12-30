import type { ServicioSesion } from './puertos/servicio-sesion';

/**
 * Lo que cambia la cookie va de a uno. Si alguien entra mientras una renovación viene en camino, la respuesta tardía no
 * puede quedar encima de su sesión (#104).
 */
export function enFila(servicio: ServicioSesion): ServicioSesion {
  let ultimo: Promise<unknown> = Promise.resolve();
  let enCurso = 0;
  const turno = <T>(pedir: () => Promise<T>): Promise<T> => {
    // Sin nadie delante sale ya mismo: al cerrar, la petición tiene que llevar el token antes de olvidarlo.
    const este = enCurso === 0 ? pedir() : ultimo.then(pedir);
    enCurso += 1;
    ultimo = este
      .catch(() => undefined)
      .then(() => {
        enCurso -= 1;
      });
    return este;
  };
  return {
    ...servicio,
    entrar: (credenciales) => turno(() => servicio.entrar(credenciales)),
    entrarConPin: (miembroId, pin) => turno(() => servicio.entrarConPin(miembroId, pin)),
    verificarCodigo: (desafio, codigo) => turno(() => servicio.verificarCodigo(desafio, codigo)),
    activarSegundoFactor: (desafio, codigo) =>
      turno(() => servicio.activarSegundoFactor(desafio, codigo)),
    renovar: () => turno(() => servicio.renovar()),
    cerrar: () => turno(() => servicio.cerrar()),
  };
}
