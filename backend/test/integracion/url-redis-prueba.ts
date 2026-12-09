const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '::1', 'redis']);

/** URL del Redis de pruebas (REDIS_URL_PRUEBA). Solo hosts locales: nunca el Key Value de Render. */
export function urlRedisPrueba(): string {
  const texto = process.env.REDIS_URL_PRUEBA;
  if (!texto) throw new Error('Las pruebas de colas necesitan REDIS_URL_PRUEBA (Redis local)');
  const host = new URL(texto).hostname.replace(/^\[|\]$/g, '');
  if (!HOSTS_LOCALES.has(host)) {
    throw new Error(`REDIS_URL_PRUEBA debe apuntar a un Redis local, no a «${host}»`);
  }
  return texto;
}
