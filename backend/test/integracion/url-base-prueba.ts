const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '::1', 'postgres']);

/**
 * URL de la base de pruebas. Usa DATABASE_URL_PRUEBA (nunca DATABASE_URL, que puede apuntar a Neon)
 * y solo acepta hosts locales, para que las pruebas nunca toquen una base real.
 */
export function urlBasePrueba(): string {
  const texto = process.env.DATABASE_URL_PRUEBA;
  if (!texto) {
    throw new Error('Las pruebas de integración necesitan DATABASE_URL_PRUEBA (PostgreSQL local)');
  }
  const host = new URL(texto).hostname.replace(/^\[|\]$/g, '');
  if (!HOSTS_LOCALES.has(host)) {
    throw new Error(`DATABASE_URL_PRUEBA debe apuntar a un PostgreSQL local, no a «${host}»`);
  }
  return texto;
}
