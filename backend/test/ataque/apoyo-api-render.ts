import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { setTimeout as esperar } from 'node:timers/promises';
import { urlBasePrueba } from '../integracion/url-base-prueba';

/**
 * Otra API compilada, en 127.0.0.1, que cree estar detrás de Render (PROXY_DELANTE=render): la única forma de atacar los
 * límites con IPv6 y con el X-Forwarded-For que llega en producción. Usa la base local como gesthor_app y sin worker.
 */
export async function apiTrasRender(): Promise<{ url: string; apagar: () => Promise<void> }> {
  const base = new URL(urlBasePrueba());
  base.searchParams.set('options', '-c role=gesthor_app');
  const puerto = await puertoLibre();
  const api = spawn(process.execPath, ['dist/main.js'], {
    env: {
      PATH: process.env.PATH ?? '',
      NODE_ENV: 'production',
      PORT: String(puerto),
      NIVEL_REGISTRO: 'warn',
      ORIGENES_CORS: 'https://app.ataque.test',
      PROXY_DELANTE: 'render',
      TURNSTILE_SECRETO: `ataque-${randomBytes(16).toString('hex')}`,
      DATABASE_URL: base.toString(),
    },
    stdio: 'ignore',
  });
  const cerrada = new Promise<void>((resolver) => api.once('exit', () => resolver()));
  const apagar = async (): Promise<void> => {
    api.kill('SIGTERM');
    await cerrada;
  };
  const url = `http://127.0.0.1:${puerto}`;
  for (let intento = 0; intento < 100 && api.exitCode === null; intento += 1) {
    if (
      await fetch(`${url}/api/v1/salud/vivo`).then(
        (r) => r.ok,
        () => false,
      )
    )
      return { url, apagar };
    await esperar(200);
  }
  if (api.exitCode === null) await apagar();
  throw new Error('La API tras Render no arrancó');
}

function puertoLibre(): Promise<number> {
  return new Promise((resolver, rechazar) => {
    const servidor = createServer();
    servidor.once('error', rechazar);
    servidor.listen(0, '127.0.0.1', () => {
      const direccion = servidor.address();
      const puerto = typeof direccion === 'object' && direccion ? direccion.port : 0;
      servidor.close(() => resolver(puerto));
    });
  });
}
