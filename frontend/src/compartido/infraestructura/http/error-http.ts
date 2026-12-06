/**
 * Fallos posibles de una llamada HTTP. Nunca incluye cabeceras ni tokens.
 * En `respuesta` se conserva el cuerpo ya interpretado (o `undefined` si no era
 * JSON) porque algunas API envían detalles útiles con estados 4xx/5xx; quien lo
 * reciba debe validarlo y nunca registrarlo.
 */
export type ErrorHttp =
  | { readonly tipo: 'red' }
  | { readonly tipo: 'tiempo-agotado'; readonly tiempoLimiteMs: number }
  | { readonly tipo: 'respuesta'; readonly estado: number; readonly cuerpo: unknown }
  | { readonly tipo: 'formato' };
