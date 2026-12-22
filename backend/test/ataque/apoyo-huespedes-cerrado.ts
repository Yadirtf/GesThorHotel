import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { setTimeout as esperar } from 'node:timers/promises';
import { inject } from 'vitest';
import { urlBasePrueba } from '../integracion/url-base-prueba';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';

/** Segunda API local, en producción, con el registro cerrado y sin llave de documentos (#72). */
const ROLES = ['gesthor_app', 'gesthor_sesion'] as const;

/** Clave propia para los roles mientras dura; al final vuelve la del entorno, que es un hash SCRAM. */
async function conClavePropia<T>(clave: string, trabajo: () => Promise<T>): Promise<T> {
  const previas = await consultar<{ rolname: string; rolpassword: string }>(
    'SELECT rolname, rolpassword FROM pg_authid WHERE rolname = ANY($1)',
    [ROLES],
  );
  try {
    for (const rol of ROLES) await consultar(`ALTER ROLE ${rol} PASSWORD '${clave}'`, []);
    return await trabajo();
  } finally {
    for (const p of previas)
      await consultar(`ALTER ROLE ${p.rolname} PASSWORD '${p.rolpassword}'`, []);
  }
}

const puertoLibre = (): Promise<number> =>
  new Promise((resolver) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const direccion = s.address();
      s.close(() => resolver(typeof direccion === 'object' && direccion ? direccion.port : 0));
    });
  });

/** Corre el trabajo contra esa API, como recepción del hotel A. */
export async function conRegistroCerrado(
  variables: Record<string, string>,
  trabajo: (llamar: Llamar) => Promise<void>,
): Promise<void> {
  const clave = randomBytes(24).toString('hex');
  const { origen, hotelA } = inject('entorno');
  const urlDe = (rol: string) => {
    const url = new URL(urlBasePrueba());
    [url.username, url.password] = [rol, clave];
    return url.toString();
  };
  const puerto = await puertoLibre();
  const base = `http://127.0.0.1:${puerto}`;
  await conClavePropia(clave, async () => {
    const api = spawn(process.execPath, ['dist/main.js'], {
      env: {
        PATH: process.env.PATH ?? '',
        NODE_ENV: 'production',
        PORT: String(puerto),
        NIVEL_REGISTRO: 'error',
        ORIGENES_CORS: origen,
        PROXY_DELANTE: 'ninguno',
        CLAVE_SESION: randomBytes(32).toString('hex'),
        CLAVE_CIFRADO_IDENTIDAD: randomBytes(32).toString('hex'),
        SECRETO_BORDE: randomBytes(32).toString('hex'),
        TURNSTILE_SECRETO: `ataque-${randomBytes(16).toString('hex')}`,
        DATABASE_URL: urlDe('gesthor_app'),
        DATABASE_URL_SESION: urlDe('gesthor_sesion'),
        ...variables,
      },
      stdio: 'ignore',
    });
    try {
      await listo(base);
      const cabeceras: Record<string, string> = {
        'Content-Type': 'application/json',
        Origin: origen,
        'X-Gesthor-Csrf': '1',
        'X-Gesthor-Sede': hotelA.sedeId,
      };
      const llamar: Llamar = async (metodo, ruta, cuerpo) => {
        const r = await fetch(`${base}${ruta}`, {
          method: metodo,
          headers: cabeceras,
          body: cuerpo === undefined ? null : JSON.stringify(cuerpo),
        });
        const texto = await r.text();
        const json = JSON.parse(texto || 'null') as Record<string, unknown> | null;
        const deRespuesta = Object.fromEntries(r.headers.entries());
        return { estado: r.status, cabeceras: deRespuesta, texto, json, refresh: null };
      };
      const { correo, contrasena } = hotelA.recepcion;
      const sesion = await llamar('POST', '/api/v1/sesion', { correo, contrasena });
      if (sesion.estado !== 200) throw new Error(`No se pudo entrar: ${sesion.texto}`);
      cabeceras.Authorization = `Bearer ${String(sesion.json?.tokenAcceso)}`;
      await trabajo(llamar);
    } finally {
      api.kill('SIGTERM');
    }
  });
}

async function listo(base: string): Promise<void> {
  for (let i = 0; i < 100; i += 1) {
    const r = await fetch(`${base}/api/v1/salud/vivo`).catch(() => null);
    if (r?.ok) return;
    await esperar(200);
  }
  throw new Error('La segunda API no respondió en 20 s');
}
