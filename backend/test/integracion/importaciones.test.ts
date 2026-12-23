import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import {
  type ColasEncendidas,
  encenderColas,
} from '../../src/compartido/infraestructura/eventos/encender-colas';
import { ConsultarImportacion } from '../../src/modulos/habitaciones/aplicacion/consultar-importacion';
import { ProcesarImportacion } from '../../src/modulos/habitaciones/aplicacion/procesar-importacion';
import { SolicitarImportacion } from '../../src/modulos/habitaciones/aplicacion/solicitar-importacion';
import { ImportacionesPg } from '../../src/modulos/habitaciones/infraestructura/importaciones-pg';
import { manejadorImportaciones } from '../../src/modulos/habitaciones/infraestructura/manejador-importaciones';
import {
  codigo,
  consultar,
  eventos,
  habitaciones,
  type Hotel,
  hotelNuevo,
  lote,
  s,
  tipoNuevo,
  tipos,
} from './apoyo-habitaciones';
import * as apoyo from './eventos/apoyo-eventos';
import { conectarComoApp } from './rls/conexion-como-app';
import { urlRedisPrueba } from './url-redis-prueba';

/** Cargas desde Excel sobre la base real (#78), y de punta a punta con la cola. */
const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const SIN_REPORTAR = { reportarError: () => undefined, reportarAlerta: () => undefined };
const reloj = { ahora: () => new Date() };
const repositorio = () => new ImportacionesPg(ejecutor);
const solicitar = new SolicitarImportacion(repositorio(), reloj, randomUUID, SIN_REPORTAR);
const ver = new ConsultarImportacion(repositorio(), reloj);
/** Cada uno con su propio turno, como dos instancias de la API. */
const procesar = (quien: Solicitante, id: string) =>
  new ProcesarImportacion(repositorio(), reloj, randomUUID, SIN_REPORTAR).ejecutar(
    contextoDe(quien),
    id,
  );
const estado = async (quien: Solicitante, id: string) => {
  const r = await ver.ejecutar(quien, id);
  return r.ok ? r.valor : r.error.codigo;
};

const conTipo = async (nombre = 'Doble'): Promise<{ hotel: Hotel; tipoId: string }> => {
  const hotel = await hotelNuevo();
  const t = tipoNuevo(nombre);
  await tipos.crear(hotel.centro, t);
  return { hotel, tipoId: t.tipoId };
};
const pedido = (numeros: readonly string[], piso: string | null = 'Piso 1') => ({
  importacionId: randomUUID(),
  filas: numeros.map((numero) => ({ numero, tipo: 'Doble', piso })),
});
const seguidos = (cuantos: number, desde = 1000) =>
  Array.from({ length: cuantos }, (_, i) => String(desde + i));

let colas: ColasEncendidas | undefined;
afterEach(async () => {
  await colas?.apagar();
  colas = undefined;
});

describe('cargas en PostgreSQL', () => {
  it('500 habitaciones en 10 pisos entran de una vez, y las filas se borran al terminar', async () => {
    const { hotel } = await conTipo();
    const p = pedido(seguidos(500));
    const filas = p.filas.map((f, i) => ({ ...f, piso: `Piso ${i % 10}` }));
    expect(codigo(await solicitar.ejecutar(hotel.centro, { ...p, filas }))).toBe('ok');
    await procesar(hotel.centro, p.importacionId);
    expect(await estado(hotel.centro, p.importacionId)).toMatchObject({
      estado: 'lista',
      creadas: 500,
    });
    const leido = await consultar.ejecutar(hotel.centro);
    expect([leido.habitaciones.length, leido.pisos.length]).toEqual([500, 10]);
    const { rows } = await s.admin.pool.query(
      'SELECT filas FROM importaciones_habitaciones WHERE id = $1',
      [p.importacionId],
    );
    expect(rows).toEqual([{ filas: null }]);
  });

  it('procesada por dos instancias a la vez, se crea una sola vez', async () => {
    const { hotel } = await conTipo();
    const p = pedido(['101', '102']);
    await solicitar.ejecutar(hotel.centro, p);
    await Promise.all([1, 2, 3].map(() => procesar(hotel.centro, p.importacionId)));
    expect((await consultar.ejecutar(hotel.centro)).habitaciones).toHaveLength(2);
    const importadas = (await eventos(hotel.empresaId)).filter((t) => t.endsWith('.importadas'));
    expect(importadas).toHaveLength(1);
  });

  it('a la vez con el alta a mano y con el borrado del tipo: nunca a medias ni repetida', async () => {
    const { hotel, tipoId } = await conTipo();
    const p = pedido(['101', '102']);
    await solicitar.ejecutar(hotel.centro, p);
    await Promise.all([
      procesar(hotel.centro, p.importacionId),
      habitaciones.agregar(hotel.centro, lote(tipoId, ['101'])),
    ]);
    const numeros = (await consultar.ejecutar(hotel.centro)).habitaciones.map((h) => h.numero);
    expect(numeros).toEqual(['101', '102']);

    const otro = await conTipo();
    const q = pedido(['201']);
    await solicitar.ejecutar(otro.hotel.centro, q);
    const [, borrado] = await Promise.all([
      procesar(otro.hotel.centro, q.importacionId),
      tipos.eliminar(otro.hotel.centro, otro.tipoId),
    ]);
    const final = await estado(otro.hotel.centro, q.importacionId);
    expect(final).toMatchObject({ estado: borrado.ok ? 'fallida' : 'lista' });
    expect((await consultar.ejecutar(otro.hotel.centro)).habitaciones).toHaveLength(
      borrado.ok ? 0 : 1,
    );
  });

  it('dos personas suben a la vez: una entra y la otra espera', async () => {
    const { hotel } = await conTipo();
    const r = await Promise.all(
      [pedido(['101']), pedido(['102'])].map((p) =>
        new SolicitarImportacion(repositorio(), reloj, randomUUID, SIN_REPORTAR).ejecutar(
          hotel.centro,
          p,
        ),
      ),
    );
    expect(r.map(codigo).sort()).toEqual(['importacion.en_curso', 'ok']);
  });

  it('otra sede no la ve ni la procesa, y no puede reusar su id', async () => {
    const { hotel } = await conTipo();
    await tipos.crear(hotel.playa, tipoNuevo('Doble'));
    const p = pedido(['101']);
    await solicitar.ejecutar(hotel.centro, p);
    expect(await estado(hotel.playa, p.importacionId)).toBe('importacion.no_encontrada');
    expect(await ver.ultima(hotel.playa)).toBeNull();
    await procesar(hotel.playa, p.importacionId);
    expect(await estado(hotel.centro, p.importacionId)).toMatchObject({ estado: 'pendiente' });
    expect(codigo(await solicitar.ejecutar(hotel.playa, p))).toBe('importacion.id_en_uso');
    expect((await ver.ultima(hotel.centro))?.importacionId).toBe(p.importacionId);
  });

  it('con la cola encendida se crea sola, a nombre de quien subió el archivo', async () => {
    const worker = conectarComoApp('gesthor_worker');
    const redis = new Redis(urlRedisPrueba());
    try {
      await apoyo.vaciarOutbox(s.admin);
      await redis.flushdb();
      const { hotel } = await conTipo();
      const p = pedido(['301', '302']);
      await solicitar.ejecutar(hotel.centro, p);
      colas = encenderColas({
        ejecutor: apoyo.ejecutorSobre(worker),
        urlRedis: urlRedisPrueba(),
        manejadores: [
          manejadorImportaciones(
            new ProcesarImportacion(repositorio(), reloj, randomUUID, SIN_REPORTAR),
          ),
        ],
        reportador: { reportarError: vi.fn(), reportarAlerta: vi.fn() },
        avisos: { warn: () => undefined },
      });
      await vi.waitFor(
        async () =>
          expect(await estado(hotel.centro, p.importacionId)).toMatchObject({ estado: 'lista' }),
        { timeout: 15_000, interval: 100 },
      );
      const { rows } = await s.admin.pool.query<{ usuario_id: string }>(
        `SELECT usuario_id FROM plataforma.outbox WHERE empresa_id = $1 AND tipo = 'habitaciones.importadas'`,
        [hotel.empresaId],
      );
      expect(rows).toEqual([{ usuario_id: hotel.centro.cuentaId }]);
    } finally {
      await colas?.apagar();
      colas = undefined;
      redis.disconnect();
      await worker.pool.end();
    }
  });
});
