import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { connect, createServer, type Socket } from 'node:net';
import { setTimeout as esperar } from 'node:timers/promises';
import { inject } from 'vitest';
import { FirmadorJose } from '../../src/modulos/identidad/infraestructura/firmador-jose';
import { llaveDeSemilla } from '../../src/modulos/identidad/infraestructura/llaves-ed25519';
import { urlBasePrueba } from '../integracion/url-base-prueba';
import { urlRedisPrueba } from '../integracion/url-redis-prueba';
import { cuentaDe } from './apoyo-auditoria';
import { sidDe } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import type { Empleado } from './apoyo-reservas';

/**
 * Otra API compilada, en 127.0.0.1 y con la misma base, para los ataques que no pueden compartir la del entorno: llenarla,
 * apagarla o ponerle Redis. La prueba conoce su llave de firma: así puede hacer tokens vencidos o de muchas sesiones.
 */
export async function otraApi(extra: Record<string, string> = {}) {
  const urlDe = (rol: string): string => {
    const base = new URL(urlBasePrueba());
    base.searchParams.set('options', `-c role=${rol}`);
    return base.toString();
  };
  const puerto = await puertoLibre();
  const semilla = randomBytes(32).toString('hex');
  const proceso = spawn(process.execPath, ['dist/main.js'], {
    env: {
      PATH: process.env.PATH ?? '',
      // No «production»: ahí exige entrar a la base como gesthor_sesion, con una clave que solo tiene el entorno.
      NODE_ENV: 'test',
      PORT: String(puerto),
      NIVEL_REGISTRO: 'warn',
      ORIGENES_CORS: inject('entorno').origen,
      PROXY_DELANTE: 'ninguno',
      CLAVE_SESION: semilla,
      TURNSTILE_SECRETO: `ataque-${randomBytes(16).toString('hex')}`,
      DATABASE_URL: urlDe('gesthor_app'),
      DATABASE_URL_SESION: urlDe('gesthor_sesion'),
      ...extra,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let registro = '';
  for (const salida of [proceso.stdout, proceso.stderr])
    salida.on('data', (parte: Buffer) => (registro += parte.toString()));
  const url = `http://127.0.0.1:${puerto}`;
  const salida = new Promise<number | null>((listo) => proceso.once('exit', listo));
  await esperarSalud(url, proceso, () => registro);
  return {
    url,
    proceso,
    salida,
    registro: () => registro,
    apagar: async () => {
      proceso.kill('SIGTERM');
      const reloj = setTimeout(() => proceso.kill('SIGKILL'), 10_000);
      await salida;
      clearTimeout(reloj);
    },
    /** Un token firmado con la llave de esta API, emitido hace `minutos`. */
    firmar: async (e: Empleado, sesionId = sidDe(e.token), minutos = 0): Promise<string> =>
      (
        await new FirmadorJose(
          [llaveDeSemilla(semilla)],
          () => new Date(Date.now() - minutos * 60_000),
        ).firmar({
          cuentaId: await cuentaDe(e.miembroId),
          empresaId: empresaDe(e.token),
          sesionId,
          metodo: 'pwd',
        })
      ).token,
  };
}
export type OtraApi = Awaited<ReturnType<typeof otraApi>>;

const empresaDe = (token: string): string =>
  (JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as { emp: string })
    .emp;

/** `n` sesiones más de esa persona, como si hubiera entrado `n` veces: no hay tope de sesiones por cuenta. */
export async function masSesiones(e: Empleado, n: number): Promise<string[]> {
  const ids = Array.from({ length: n }, () => randomUUID());
  await consultar(
    `INSERT INTO plataforma.sesiones (id, cuenta_id, empresa_id, hash_refresh, vence_en, metodo)
     SELECT i, cuenta_id, empresa_id, sha256(i::text::bytea), vence_en, metodo
       FROM plataforma.sesiones, unnest($2::uuid[]) i WHERE id = $1`,
    [sidDe(e.token), ids],
  );
  return ids;
}

async function esperarSalud(url: string, proceso: ChildProcess, registro: () => string) {
  for (let intento = 0; intento < 100 && proceso.exitCode === null; intento += 1) {
    const vivo = await fetch(`${url}/api/v1/salud/vivo`).then(
      (r) => r.ok,
      () => false,
    );
    if (vivo) return;
    await esperar(200);
  }
  proceso.kill('SIGKILL');
  throw new Error(`La otra API no arrancó: ${registro().slice(-500)}`);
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

/** Un cable propio hasta el Redis de pruebas: se puede cortar sin tumbar el de nadie. */
export async function cable() {
  const real = new URL(urlRedisPrueba());
  const canales = new Set<Socket>();
  const servidor = createServer((entrada) => {
    const salida = connect(Number(real.port || 6379), real.hostname);
    for (const [uno, otro] of [
      [entrada, salida],
      [salida, entrada],
    ] as const) {
      canales.add(uno);
      uno.on('error', () => undefined).on('close', () => otro.destroy());
      uno.pipe(otro);
    }
  });
  const puerto = await puertoLibre();
  const enlazar = () => new Promise<void>((si) => servidor.listen(puerto, '127.0.0.1', si));
  await enlazar();
  return {
    url: `redis://127.0.0.1:${puerto}`,
    enlazar,
    cortar: async () => {
      const cerrado = new Promise((si) => servidor.close(si));
      for (const canal of canales) canal.destroy();
      canales.clear();
      await cerrado;
    },
  };
}
