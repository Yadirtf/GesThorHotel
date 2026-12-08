const LARGO_MAXIMO = 200;

/**
 * Deja un mensaje de error apto para logs y Sentry: solo la primera línea (drizzle pone los
 * parámetros de la consulta en la segunda), sin lo que siga a "params:", sin correos ni
 * números largos (documentos, teléfonos, tarjetas) y recortado.
 */
export function sanearMensaje(mensaje: string): string {
  const primeraLinea = mensaje.split('\n')[0] ?? '';
  const sinParametros = primeraLinea.split(/\bparams:/i)[0] ?? '';
  const saneado = sinParametros
    .replace(/[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+/g, '[correo]')
    .replace(/\d[\d\s.-]{4,}\d/g, '[número]')
    .trim();
  return saneado.length > LARGO_MAXIMO ? `${saneado.slice(0, LARGO_MAXIMO)}…` : saneado;
}

/** Tipo, mensaje saneado y solo las líneas de la pila (nunca el mensaje original repetido). */
export function resumirError(error: unknown): string {
  if (!(error instanceof Error)) return 'Error desconocido';
  const pila = (error.stack ?? '')
    .split('\n')
    .filter((linea) => linea.trimStart().startsWith('at '))
    .join('\n');
  return `${error.name}: ${sanearMensaje(error.message)}${pila ? `\n${pila}` : ''}`;
}
