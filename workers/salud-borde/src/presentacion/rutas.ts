import { type Hono } from 'hono';

/**
 * Rutas públicas. `/salud` no consulta al núcleo: así nadie puede usar este Worker para golpear la API.
 * El estado del canal con el núcleo lo vigila el cron y queda en los registros.
 */
export function registrarRutas(app: Hono): Hono {
  app.get('/salud', (c) => c.json({ estado: 'ok', servicio: 'salud-borde' }));
  return app;
}
