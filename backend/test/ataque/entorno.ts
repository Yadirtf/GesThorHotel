import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as esperar } from 'node:timers/promises';
import type { TestProject } from 'vitest/node';
import { crearConexion } from '../../src/compartido/infraestructura/base-datos/crear-conexion';
import prepararBase from '../integracion/preparar-base';
import { urlBasePrueba } from '../integracion/url-base-prueba';
import { sembrarHoteles } from './sembrar';

const ROLES = { app: 'gesthor_app', sesion: 'gesthor_sesion', worker: 'gesthor_worker' } as const;
const ORIGEN = 'https://app.ataque.test';
const MAIN = 'dist/main.js';

/**
 * Levanta el entorno de ataque: migra el PostgreSQL LOCAL de pruebas, da LOGIN con clave de un solo uso a los
 * roles propios (como hace el despliegue en Neon), siembra dos hoteles y arranca la API compilada en modo
 * producción en 127.0.0.1. Los roles son de todo el clúster: usa un PostgreSQL de pruebas, no el de tu
 * desarrollo diario, porque al terminar vuelven a NOLOGIN. Nunca apunta a Neon ni a la API publicada: urlBasePrueba solo acepta hosts locales.
 */
export default async function levantarEntorno(proyecto: TestProject): Promise<() => Promise<void>> {
  if (!existsSync(MAIN))
    throw new Error('Falta la API compilada: corre «pnpm build» antes de atacar');
  await prepararBase();
  const base = urlBasePrueba();
  const admin = crearConexion(base, { maximoConexiones: 1, limiteConsultaMs: 0 });
  const clave = randomBytes(24).toString('hex');
  const urlDe = (rol: string): string => {
    const url = new URL(base);
    url.username = rol;
    url.password = clave;
    url.searchParams.delete('options');
    return url.toString();
  };
  const cerrarRoles = async (): Promise<void> => {
    for (const rol of Object.values(ROLES)) {
      await admin.pool.query(`ALTER ROLE ${rol} NOLOGIN PASSWORD NULL`);
    }
  };
  // Si una corrida anterior se cortó a mitad (Ctrl+C), sus roles siguen con LOGIN y una clave que nadie
  // conoce: se cierran antes de empezar. Un fallo al levantar los cierra en el catch.
  await cerrarRoles();
  let api: ChildProcess | null = null;
  const apagar = async (): Promise<void> => {
    api?.kill('SIGTERM');
    await cerrarRoles();
    await admin.pool.end();
  };
  try {
    for (const rol of Object.values(ROLES)) {
      await admin.pool.query(`ALTER ROLE ${rol} LOGIN PASSWORD '${clave}'`);
    }
    const { hotelA, hotelB } = await sembrarHoteles();
    const puerto = await puertoLibre();
    api = arrancarApi(puerto, {
      DATABASE_URL: urlDe(ROLES.app),
      DATABASE_URL_SESION: urlDe(ROLES.sesion),
      DATABASE_URL_DESPACHADOR: urlDe(ROLES.worker),
    });
    const url = `http://127.0.0.1:${puerto}`;
    await esperarSalud(url, api);
    proyecto.provide('entorno', { api: url, origen: ORIGEN, hotelA, hotelB });
  } catch (error) {
    await apagar();
    throw error;
  }
  return apagar;
}

/** Entorno mínimo y explícito: no hereda variables de la máquina (ni secretos ni DATABASE_URL reales). */
function arrancarApi(puerto: number, urls: Record<string, string>): ChildProcess {
  const proceso = spawn(process.execPath, [MAIN], {
    env: {
      PATH: process.env.PATH ?? '',
      NODE_ENV: 'production',
      PORT: String(puerto),
      NIVEL_REGISTRO: 'warn',
      ORIGENES_CORS: ORIGEN,
      PROXY_DELANTE: 'ninguno',
      REGISTRO_ABIERTO: 'no',
      CLAVE_SESION: randomBytes(32).toString('hex'),
      SECRETO_BORDE: randomBytes(32).toString('hex'),
      // Activa el tope por correo (#153). Nunca se llama a Cloudflare: ningún ataque resuelve el reto.
      TURNSTILE_SECRETO: `ataque-${randomBytes(16).toString('hex')}`,
      ...urls,
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  return proceso;
}

async function esperarSalud(url: string, api: ChildProcess): Promise<void> {
  for (let intento = 0; intento < 100; intento += 1) {
    if (api.exitCode !== null)
      throw new Error(`La API terminó al arrancar (código ${api.exitCode})`);
    try {
      if ((await fetch(`${url}/api/v1/salud/vivo`)).ok) return;
    } catch {
      // Aún no escucha.
    }
    await esperar(200);
  }
  api.kill('SIGTERM');
  throw new Error('La API no respondió en 20 s');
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
