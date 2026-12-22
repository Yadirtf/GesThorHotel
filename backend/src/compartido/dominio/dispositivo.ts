/** Desde qué clase de equipo se pide. Es todo lo que se guarda: nunca el navegador ni la red (ADR-0016). */
export const DISPOSITIVOS = ['celular', 'computador'] as const;
export type Dispositivo = (typeof DISPOSITIVOS)[number];

/**
 * Lo dice el navegador (User-Agent), así que orienta y no prueba nada. Una tableta cuenta como celular; lo que no
 * es un navegador queda sin decir.
 */
export function dispositivoDe(agente: string | undefined): Dispositivo | null {
  if (!agente?.startsWith('Mozilla/')) return null;
  return /Mobi|Android|iPhone|iPad/.test(agente.slice(0, 500)) ? 'celular' : 'computador';
}
