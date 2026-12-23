import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { NOMBRE_COLA } from '../../src/compartido/infraestructura/eventos/cola-bullmq';
import { encenderColas } from '../../src/compartido/infraestructura/eventos/encender-colas';
import { ejecutorSobre } from '../integracion/eventos/apoyo-eventos';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { urlRedisPrueba } from '../integracion/url-redis-prueba';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  aceptada,
  admin,
  conManejador,
  conTipo,
  fila,
  limpiarImportaciones,
  ver,
} from './apoyo-importaciones';
import { despedir } from './apoyo-reservas';
import { usarIpsDesde } from './cliente';

/** Quien puede escribir en Redis no crea habitaciones (#78): despachador, cola y consumidor reales. */
const { hotelA } = inject('entorno');
let centro: Llamar;
let deB: Llamar;
let pendiente: string;
let ajena: string;

usarIpsDesde(220);
beforeAll(async () => {
  await limpiarImportaciones();
  centro = (await admin()).llamar;
  deB = (await admin('hotelB')).llamar;
  for (const llamar of [centro, deB]) await conTipo(llamar);
  pendiente = await aceptada(centro, [fila('102')]);
  ajena = await aceptada(deB, [fila('301')]);
});
afterAll(async () => {
  await despedir();
  await limpiarImportaciones();
});

describe('trabajos forjados', () => {
  it('con la cola de verdad: los trabajos forjados no hacen nada y la carga legítima termina', async () => {
    const url = new URL(urlRedisPrueba());
    url.pathname = '/14';
    const redis = new Redis(url.toString(), { maxRetriesPerRequest: null });
    await redis.flushdb();
    const cola = new Queue(NOMBRE_COLA, { connection: redis });
    const worker = conectarComoApp('gesthor_worker');
    const [mio] = await consultar<{ id: string }>(
      `SELECT id FROM plataforma.outbox WHERE carga->>'importacionId' = $1`,
      [pendiente],
    );
    const [suyo] = await consultar<{ id: string }>(
      `SELECT id FROM plataforma.outbox WHERE carga->>'importacionId' = $1`,
      [ajena],
    );
    // El resto de la outbox, incluido el evento del hotel B, ya se da por publicado.
    await consultar(
      'UPDATE plataforma.outbox SET publicado_en = now() WHERE publicado_en IS NULL AND id <> $1',
      [mio!.id],
    );
    const manejador = 'habitaciones.importar';
    const forjados = [
      { id: `${suyo!.id}__${manejador}`, data: { eventoId: suyo!.id, manejador } },
      { id: 'otro', data: { eventoId: suyo!.id, manejador } },
      { id: 'mas', data: { eventoId: suyo!.id, manejador, empresaId: hotelA.empresaId } },
    ];
    for (const { id, data } of forjados) await cola.add(manejador, data, { jobId: id });
    try {
      await conManejador(async (m) => {
        const colas = encenderColas({
          ejecutor: ejecutorSobre(worker),
          urlRedis: url.toString(),
          manejadores: [m],
          reportador: { reportarError: vi.fn(), reportarAlerta: vi.fn() },
          avisos: { warn: () => undefined },
        });
        try {
          await expect
            .poll(async () => (await ver(centro, pendiente)).json, {
              timeout: 20_000,
              interval: 500,
            })
            .toMatchObject({ estado: 'lista', creadas: 1 });
          await expect.poll(() => cola.getFailedCount(), { timeout: 5_000 }).toBe(3);
        } finally {
          await colas.apagar();
        }
      });
      expect((await ver(deB, ajena)).json).toMatchObject({ estado: 'pendiente', creadas: null });
    } finally {
      await redis.flushdb();
      await cola.close();
      redis.disconnect();
      await worker.pool.end();
    }
  });
});
