import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ColaEventos,
  EventoPublicado,
  ManejadorEvento,
} from '../../../src/compartido/aplicacion/puertos/eventos';
import {
  ColaEventosBullMq,
  type DatosTrabajo,
  idTrabajo,
  NOMBRE_COLA,
} from '../../../src/compartido/infraestructura/eventos/cola-bullmq';
import { DespachadorOutbox } from '../../../src/compartido/infraestructura/eventos/despachador-outbox';
import {
  type ColasEncendidas,
  encenderColas,
} from '../../../src/compartido/infraestructura/eventos/encender-colas';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp, IDS } from '../rls/conexion-como-app';
import { urlRedisPrueba } from '../url-redis-prueba';
import * as apoyo from './apoyo-eventos';

/** De punta a punta con PostgreSQL y Redis reales: outbox → entregas → cola → manejador. */
const admin = conectarBasePrueba();
const app = conectarComoApp();
const worker = conectarComoApp('gesthor_worker');
const urlRedis = urlRedisPrueba();
const redis = new Redis(urlRedis);
const queue = new Queue<DatosTrabajo>(NOMBRE_COLA, { connection: redis });
/** Quien escribe en Redis puede meter cualquier cosa en la cola. */
const atacante = new Queue<Record<string, unknown>>(NOMBRE_COLA, { connection: redis });
const reportador = { reportarError: vi.fn(), reportarAlerta: vi.fn() };
let colas: ColasEncendidas | undefined;
afterAll(async () => {
  await redis.flushdb();
  await Promise.all([queue.close(), atacante.close()]);
  redis.disconnect();
  await Promise.all([admin.pool.end(), app.pool.end(), worker.pool.end()]);
});
beforeEach(async () => {
  await apoyo.vaciarOutbox(admin);
  await redis.flushdb();
  reportador.reportarAlerta.mockClear();
});
afterEach(async () => {
  await colas?.apagar();
  colas = undefined;
});

const manejadorCon = (manejar: ManejadorEvento['manejar'], nombre = 'facturacion.facturar') => ({
  nombre,
  tipos: ['reservas.creada'],
  manejar: vi.fn(manejar),
});
const sinCola: ColaEventos = {
  encolar: () => Promise.resolve(),
  reencolar: () => Promise.resolve(),
};
const encender = (manejadores: ManejadorEvento[], url = urlRedis, intentos?: number) => {
  colas = encenderColas({
    ejecutor: apoyo.ejecutorSobre(worker),
    urlRedis: url,
    manejadores,
    reportador,
    avisos: { warn: () => undefined },
    ...(intentos ? { maximoIntentos: intentos } : {}),
  });
};
const esperar = (prueba: () => unknown) => vi.waitFor(prueba, { timeout: 15_000, interval: 100 });

describe('colas con Redis real', () => {
  it('cada evento llega una vez a cada manejador suscrito, con su contexto, y queda registrado', async () => {
    const facturar = manejadorCon(() => Promise.resolve());
    const correo = manejadorCon(() => Promise.resolve(), 'correo.confirmar');
    await apoyo.registrarComoEmpresa(app, IDS.empresaA, 3);
    encender([facturar, correo]);
    await esperar(async () => expect(await apoyo.leerIntentos(admin)).toHaveLength(6));
    expect(facturar.manejar).toHaveBeenCalledTimes(3);
    expect(correo.manejar).toHaveBeenCalledTimes(3);
    expect(facturar.manejar.mock.calls[0]?.[0]).toMatchObject<Partial<EventoPublicado>>({
      empresaId: IDS.empresaA,
      sedeId: IDS.sedeA1,
      tipo: 'reservas.creada',
    });
    expect((await apoyo.leerEntregas(admin)).every((e) => e.procesada)).toBe(true);
  });

  it('si el manejador falla, la cola lo reintenta con espera y solo a él', async () => {
    const correo = manejadorCon(() => Promise.resolve(), 'correo.confirmar');
    const facturar = manejadorCon(() => Promise.resolve());
    facturar.manejar.mockRejectedValueOnce(new Error('CONTA no responde'));
    await apoyo.registrarComoEmpresa(app, IDS.empresaA);
    encender([facturar, correo]);
    await esperar(async () => expect(await apoyo.leerIntentos(admin)).toHaveLength(3));
    expect(correo.manejar).toHaveBeenCalledTimes(1);
    expect(
      (await apoyo.leerIntentos(admin)).filter((i) => i.manejador === 'facturacion.facturar'),
    ).toEqual([
      {
        manejador: 'facturacion.facturar',
        intento: 1,
        resultado: 'fallo',
        error: 'Error: CONTA no responde',
      },
      { manejador: 'facturacion.facturar', intento: 2, resultado: 'exito', error: null },
    ]);
  });

  it('al agotar los intentos abandona la entrega en la base y avisa', async () => {
    const facturar = manejadorCon(() => Promise.reject(new Error('sigue caído')));
    await apoyo.registrarComoEmpresa(app, IDS.empresaA);
    encender([facturar], urlRedis, 2);
    await esperar(async () => expect((await apoyo.leerEntregas(admin))[0]?.abandonada).toBe(true));
    // Los intentos los cuenta la base: el segundo fallo ya es el último.
    expect((await apoyo.leerIntentos(admin)).map((i) => i.resultado)).toEqual([
      'fallo',
      'abandonado',
    ]);
    expect(reportador.reportarAlerta).toHaveBeenCalledWith(
      'Entrega de evento abandonada',
      expect.any(Object),
    );
  });

  it('un trabajo inventado o copiado en Redis no ejecuta nada ni suplanta a otra empresa', async () => {
    const facturar = manejadorCon(() => Promise.resolve());
    await apoyo.registrarComoEmpresa(app, IDS.empresaA);
    const real = await publicarSinConsumidor(facturar.nombre);
    const ajena = { ...real, empresaId: IDS.empresaB, carga: { monto: '-1' } };
    await atacante.add('x', ajena, { jobId: idTrabajo(real) }); // se adelanta al despachador
    await atacante.add('x', real, { jobId: 'copia-1' }); // copia para ejecutarla dos veces
    const inventada = {
      eventoId: '22222222-2222-4222-8222-222222222222',
      manejador: facturar.nombre,
    };
    await atacante.add('x', inventada, { jobId: idTrabajo(inventada) });
    encender([facturar]);
    await esperar(async () => expect(await queue.getFailedCount()).toBe(3));
    expect(facturar.manejar).not.toHaveBeenCalled();
    expect(reportador.reportarAlerta).not.toHaveBeenCalled(); // los intentos de la cola no abandonan
    // El reconciliador borra el trabajo envenenado y la entrega real llega, una sola vez y con su empresa.
    await envejecerEntregas();
    await colas?.apagar();
    encender([facturar]);
    await esperar(() => expect(facturar.manejar).toHaveBeenCalledTimes(1));
    expect(facturar.manejar.mock.calls[0]?.[0]).toMatchObject({
      empresaId: IDS.empresaA,
      carga: { n: 0 },
    });
  });

  it('con Redis caído el evento espera en la outbox y sale cuando Redis vuelve', async () => {
    const facturar = manejadorCon(() => Promise.resolve());
    await apoyo.registrarComoEmpresa(app, IDS.empresaA);
    encender([facturar], 'redis://localhost:1/15');
    await esperar(async () =>
      expect((await apoyo.leerOutbox(admin))[0]?.intentos_publicacion).toBeGreaterThan(0),
    );
    await colas?.apagar();
    await apoyo.adelantarReloj(admin);
    encender([facturar]);
    await esperar(() => expect(facturar.manejar).toHaveBeenCalledTimes(1));
  });

  it('si Redis pierde los trabajos, el reconciliador los revive hasta el manejador', async () => {
    const facturar = manejadorCon(() => Promise.resolve());
    await apoyo.registrarComoEmpresa(app, IDS.empresaA);
    await publicarSinConsumidor(facturar.nombre, new ColaEventosBullMq(queue));
    await redis.flushdb(); // Key Value gratuito reiniciado: la cola quedó vacía
    await envejecerEntregas();
    encender([facturar]);
    await esperar(() => expect(facturar.manejar).toHaveBeenCalledTimes(1));
  });

  it('un trabajo corrupto en Redis no frena al reconciliador: lo borra y la entrega llega', async () => {
    const facturar = manejadorCon(() => Promise.resolve());
    await apoyo.registrarComoEmpresa(app, IDS.empresaA, 2);
    await publicarSinConsumidor(facturar.nombre);
    const [corrupta] = await apoyo.leerEntregas(admin);
    const id = idTrabajo({ eventoId: corrupta?.evento_id ?? '', manejador: facturar.nombre });
    await redis.hset(`bull:${NOMBRE_COLA}:${id}`, { name: 'x', data: '{roto', opts: '{}' });
    await envejecerEntregas();
    encender([facturar]);
    await esperar(() => expect(facturar.manejar).toHaveBeenCalledTimes(2));
  });
});

/** Publica con el despachador real pero sin consumidor; devuelve la entrega creada. */
async function publicarSinConsumidor(manejador: string, cola: ColaEventos = sinCola) {
  await new DespachadorOutbox(apoyo.ejecutorSobre(worker), cola, () => [
    manejador,
  ]).publicarPendientes();
  const [fila] = await apoyo.leerEntregas(admin);
  return { eventoId: fila?.evento_id ?? '', manejador };
}

const envejecerEntregas = () =>
  admin.pool.query(`UPDATE plataforma.entregas SET encolada_en = now() - interval '20 minutes'`);
