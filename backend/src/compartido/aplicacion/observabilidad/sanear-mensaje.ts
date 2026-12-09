const LARGO_MAXIMO = 200;

/** `password=x`, `access_token: "a b"`, `{"api_key":"y"}`…: deja el nombre y oculta el valor. */
const CLAVE_VALOR =
  /(\b[\w-]{0,40}?(?:token|secret|password|passwd|clave|key|signature|firma)[\w-]{0,40}["']?\s{0,5}[=:]\s{0,5})("[^"]{0,200}"|'[^']{0,200}'|[^\s"',}&]+)/gi;

/** Antes de aplicar las expresiones se recorta: ninguna recorre más que esto, aunque el mensaje sea enorme. */
const LARGO_ENTRADA = 1_000;

/**
 * Deja un mensaje de error apto para logs y Sentry: solo la primera línea (drizzle pone los
 * parámetros de la consulta en la segunda), sin lo que siga a "params:", sin URLs (pueden llevar
 * usuario y clave), tokens ni claves, sin correos ni números largos (documentos, teléfonos, tarjetas)
 * y recortado.
 */
export function sanearMensaje(mensaje: string): string {
  const primeraLinea = (mensaje.split('\n', 1)[0] ?? '').slice(0, LARGO_ENTRADA);
  const sinParametros = primeraLinea.split(/\bparams:/i)[0] ?? '';
  const saneado = sinParametros
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[url]')
    .replace(/\b(Bearer|Basic)\s+\S+/gi, '$1 [oculto]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[jwt]')
    .replace(/\b(?:prv|pub)_(?:prod|test)_\w+|\b(?:prod|test)_(?:integrity|events)_\w+/g, '[llave]')
    .replace(CLAVE_VALOR, '$1[oculto]')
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
