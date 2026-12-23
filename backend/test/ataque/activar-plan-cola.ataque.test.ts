import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOMBRE_COLA } from '../../src/compartido/infraestructura/eventos/cola-bullmq';
import { encenderColas } from '../../src/compartido/infraestructura/eventos/encender-colas';
import { ejecutorSobre } from '../integracion/eventos/apoyo-eventos';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { urlRedisPrueba } from '../integracion/url-redis-prueba';
import {
  conActivacion,
  entregar,
  estadoDe,
  hechosReales,
  inventado,
  movimientosDe,
  ordenReal,
  vigenciaDe,
} from './apoyo-activar-plan';
import { avisar } from './apoyo-avisos-wompi';
import { consultar } from './apoyo-habitaciones';
import { type Hotel, hotelDe, sedeExtra } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  comoRol,
  duenaNueva,
  ordenConPago,
  publicarVenta,
  transaccion,
  type Venta,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** Eventos falsos, ajenos o repetidos en la cola que enciende el plan (#82, ADR-0009): manda lo que dice la orden. */
let venta: Venta;
let ana: string;
let hotel: Hotel;
let otro: Hotel;

usarIpsDesde(35);
beforeAll(async () => {
  await quitarOperadores();
  venta = await publicarVenta();
});
beforeEach(async () => {
  ana = await duenaNueva();
  hotel = hotelDe(ana);
  otro = hotelDe(await duenaNueva());
});
afterAll(quitarOperadores);

async function pagada(de: Hotel, opciones = {}) {
  const o = await ordenReal(de, venta, opciones);
  await avisar(transaccion('APPROVED', o.referencia));
  return o;
}

describe('el evento', () => {
  it('de una orden sin pagar, de prueba, ajena o inexistente no enciende nada en ningún hotel', async () => {
    const pendiente = await ordenReal(hotel, venta);
    const suya = await pagada(otro);
    const dePrueba = await ordenConPago(await duenaNueva(), venta);
    await avisar(transaccion('APPROVED', dePrueba.referencia));
    await entregar(inventado(hotel, { ordenId: pendiente.ordenId }));
    for (const ordenId of [suya.ordenId, dePrueba.ordenId, randomUUID()])
      for (const tipo of ['cobros.orden-pagada', 'cobros.orden-anulada'])
        await expect(entregar(inventado(hotel, { ordenId }, tipo))).rejects.toThrow(
          'No existe la orden que se iba a activar',
        );
    expect(await movimientosDe(hotel.sedeId)).toEqual([]);
    expect(await movimientosDe(otro.sedeId)).toEqual([]);
  });

  it('con campos de más, la sede de otro o una carga rota no cambia qué se enciende', async () => {
    const { ordenId } = await pagada(hotel);
    for (const carga of [
      null,
      {},
      { ordenId: 'x' },
      { ordenId: [ordenId] },
      `{"ordenId":"${ordenId}"}`,
    ])
      await expect(entregar(inventado(hotel, carga)), JSON.stringify(carga)).rejects.toThrow();
    expect(await movimientosDe(hotel.sedeId)).toEqual([]);
    const conSedeAjena = { empresaId: hotel.empresaId, sedeId: otro.sedeId };
    const carga = {
      ordenId,
      empresaId: otro.empresaId,
      sedes: [{ sedeId: otro.sedeId, modulos: ['pos'] }],
      modulos: ['pos'],
      vigencia: { desde: '2020-01-01', hasta: '2099-01-01' },
    };
    await entregar(inventado(conSedeAjena, carga));
    // Un tipo cambiado tampoco: anulada, pero la orden sigue pagada.
    await entregar(inventado(hotel, { ordenId }, 'cobros.orden-anulada'));
    expect(await movimientosDe(otro.sedeId)).toEqual([]);
    const [m, ...mas] = await movimientosDe(hotel.sedeId);
    expect(mas).toEqual([]);
    expect(m).toMatchObject({ modulo: 'servicios', tipo: 'otorgar' });
    const { hasta } = (await vigenciaDe(ordenId)) as { hasta: string };
    expect(m!.venceEn).toEqual(new Date(`${hasta}T00:00:00-05:00`));
  });

  it('puesto en la outbox por SQL sale a nombre de la propia empresa, así que no toca otra', async () => {
    const suya = await pagada(otro);
    const filas = await comoRol(
      'gesthor_app',
      hotel.empresaId,
      `SELECT set_config('app.sede_id', '${hotel.sedeId}', true), set_config('app.usuario_id', '${randomUUID()}', true)`,
      `INSERT INTO plataforma.outbox (empresa_id, tipo, version, carga, ocurrido_en)
       VALUES ('${otro.empresaId}', 'cobros.orden-anulada', 1, '{"ordenId":"${suya.ordenId}"}', now())`,
    );
    expect(filas).toBe('42501');
  });

  it('si una sede se cerró después de pagar, las demás se encienden igual', async () => {
    const playa = await sedeExtra(hotel.empresaId);
    const { ordenId } = await pagada(hotel, { sedes: [playa, hotel.sedeId] });
    await consultar(`UPDATE sedes SET estado = 'inactiva' WHERE id = $1`, [playa]);
    await entregar(...(await hechosReales(ordenId)));
    expect(await estadoDe(hotel.sedeId)).toBe('activo');
  });
});

describe('la cola de verdad', () => {
  it('trabajos forjados y repetidos en Redis: enciende solo lo pagado, una vez', async () => {
    const mia = await pagada(hotel);
    const suya = await pagada(otro);
    const [mio, suyo] = [
      (await hechosReales(mia.ordenId))[0]!.id,
      (await hechosReales(suya.ordenId))[0]!.id,
    ];
    await consultar(
      'UPDATE plataforma.outbox SET publicado_en = now() WHERE publicado_en IS NULL AND id <> $1',
      [mio],
    );
    const url = new URL(urlRedisPrueba());
    url.pathname = '/14';
    const redis = new Redis(url.toString(), { maxRetriesPerRequest: null });
    await redis.flushdb();
    const cola = new Queue(NOMBRE_COLA, { connection: redis });
    const worker = conectarComoApp('gesthor_worker');
    const manejador = 'cobros.activar-plan';
    for (const [jobId, data] of Object.entries({
      ajeno: { eventoId: suyo, manejador },
      conEmpresa: { eventoId: suyo, manejador, empresaId: hotel.empresaId },
      conCarga: { eventoId: randomUUID(), manejador, carga: { ordenId: suya.ordenId } },
    }))
      await cola.add(manejador, data, { jobId });
    try {
      await conActivacion(async (m) => {
        const colas = encenderColas({
          ejecutor: ejecutorSobre(worker),
          urlRedis: url.toString(),
          manejadores: [m],
          reportador: { reportarError: vi.fn(), reportarAlerta: vi.fn() },
          avisos: { warn: () => undefined },
        });
        try {
          await expect
            .poll(() => estadoDe(hotel.sedeId), { timeout: 20_000, interval: 300 })
            .toBe('activo');
          await expect.poll(() => cola.getFailedCount(), { timeout: 5_000 }).toBe(3);
          await cola.add(manejador, { eventoId: mio, manejador }, { jobId: 'repetido' });
          await expect.poll(() => cola.getActiveCount(), { timeout: 5_000 }).toBe(0);
        } finally {
          await colas.apagar();
        }
      });
      expect(await movimientosDe(hotel.sedeId)).toHaveLength(1);
      expect(await movimientosDe(otro.sedeId)).toEqual([]);
    } finally {
      await redis.flushdb();
      await cola.close();
      redis.disconnect();
      await worker.pool.end();
    }
  });
});
