import { type Env, type Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { type RecibirEvento } from '../aplicacion/recibir-evento.js';

/** Un evento de Wompi pesa unos 2 KB. */
const BYTES_MAXIMOS_EVENTO = 64 * 1024;

/**
 * `recibir` da null si falta configuración. Un 503 hace que Wompi vuelva a enviarlo (a los 30 minutos, 3 y 24 horas);
 * con 200 da el evento por entregado.
 */
export function registrarRutas<E extends Env>(
  app: Hono<E>,
  recibir: (entorno: E['Bindings']) => RecibirEvento | null,
): Hono<E> {
  const limite = bodyLimit({
    maxSize: BYTES_MAXIMOS_EVENTO,
    onError: (c) =>
      c.json(
        {
          estado: 413,
          codigo: 'cuerpo-demasiado-grande',
          mensaje: 'El cuerpo es demasiado grande.',
        },
        413,
      ),
  });
  app.get('/salud', (c) => c.json({ estado: 'ok', servicio: 'wompi-eventos' }));
  app.use('/eventos', limite);
  app.post('/eventos', async (c) => {
    const caso = recibir(c.env);
    if (!caso) {
      return c.json({ estado: 503, codigo: 'sin-configurar', mensaje: 'No disponible.' }, 503);
    }
    const resultado = await caso.ejecutar(await c.req.text());
    if (resultado === 'rechazado') {
      return c.json({ estado: 401, codigo: 'evento-rechazado', mensaje: 'Evento rechazado.' }, 401);
    }
    if (resultado === 'ilegible') {
      return c.json({ estado: 422, codigo: 'evento-ilegible', mensaje: 'Evento ilegible.' }, 422);
    }
    return c.json({ resultado });
  });
  return app;
}
