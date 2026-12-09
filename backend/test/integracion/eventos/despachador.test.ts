import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { ColaEventos, Entrega } from '../../../src/compartido/aplicacion/puertos/eventos';
import { DespachadorOutbox } from '../../../src/compartido/infraestructura/eventos/despachador-outbox';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp, IDS } from '../rls/conexion-como-app';
import {
  adelantarReloj,
  ejecutorSobre,
  leerEntregas,
  leerOutbox,
  registrarComoEmpresa,
  vaciarOutbox,
} from './apoyo-eventos';

/** Lado del despachador (gesthor_worker): de la outbox a la cola sin perder ni duplicar eventos. */
const admin = conectarBasePrueba();
const app = conectarComoApp();
const worker = conectarComoApp('gesthor_worker');
afterAll(() => Promise.all([admin.pool.end(), app.pool.end(), worker.pool.end()]));
beforeEach(() => vaciarOutbox(admin));

/** Cola en memoria que deduplica por evento y manejador, como BullMQ con jobId. */
class ColaFalsa implements ColaEventos {
  readonly recibidas: Entrega[] = [];
  falla = false;
  private readonly ids = new Set<string>();
  encolar(entregas: readonly Entrega[]): Promise<void> {
    if (this.falla)
      return Promise.reject(new Error('ECONNREFUSED redis://usuario:clave@10.0.0.5:6379'));
    for (const e of entregas) {
      const id = `${e.eventoId}__${e.manejador}`;
      if (!this.ids.has(id)) this.recibidas.push(e);
      this.ids.add(id);
    }
    return Promise.resolve();
  }
  reencolar(entregas: readonly Entrega[]): Promise<void> {
    return this.encolar(entregas);
  }
}

const SUSCRITOS: Record<string, string[]> = {
  'reservas.creada': ['facturacion.facturar', 'correo.confirmar'],
};
const despachadorCon = (cola: ColaEventos, conexion = worker) =>
  new DespachadorOutbox(ejecutorSobre(conexion), cola, (tipo) => SUSCRITOS[tipo] ?? []);

describe('DespachadorOutbox', () => {
  it('crea una entrega por manejador suscrito, encola solo ids y marca publicado', async () => {
    await registrarComoEmpresa(app, IDS.empresaA, 2);
    await registrarComoEmpresa(app, IDS.empresaB, 1, 'huespedes.creado'); // sin suscriptores
    const cola = new ColaFalsa();
    const despachador = despachadorCon(cola);

    expect(await despachador.publicarPendientes()).toBe(3);
    expect(await despachador.publicarPendientes()).toBe(0);

    expect(cola.recibidas).toHaveLength(4);
    expect(Object.keys(cola.recibidas[0] ?? {}).sort()).toEqual(['eventoId', 'manejador']);
    expect(await leerEntregas(admin)).toHaveLength(4);
    expect((await leerOutbox(admin)).every((f) => f.publicado_en !== null)).toBe(true);
  });

  it('respeta el límite del lote', async () => {
    await registrarComoEmpresa(app, IDS.empresaA, 5);
    const despachador = despachadorCon(new ColaFalsa());
    expect(await despachador.publicarPendientes(2)).toBe(2);
    expect(await despachador.publicarPendientes(10)).toBe(3);
  });

  it('si la cola falla después del commit el evento no se pierde: espera y sale después', async () => {
    await registrarComoEmpresa(app, IDS.empresaA, 2);
    const cola = new ColaFalsa();
    cola.falla = true;
    const despachador = despachadorCon(cola);

    expect(await despachador.publicarPendientes()).toBe(0);
    for (const fila of await leerOutbox(admin)) {
      expect(fila).toMatchObject({ publicado_en: null, intentos_publicacion: 1 });
      expect(fila.espera_s).toBeGreaterThanOrEqual(1);
      expect(fila.ultimo_error).toBe('Error: ECONNREFUSED [url]'); // sin credenciales ni IP
    }
    cola.falla = false;
    expect(await despachador.publicarPendientes()).toBe(0); // aún no vence la espera

    await adelantarReloj(admin);
    expect(await despachador.publicarPendientes()).toBe(2);
    expect(cola.recibidas).toHaveLength(4);
    expect((await leerOutbox(admin)).every((f) => f.ultimo_error === null)).toBe(true);
  });

  it('la espera crece en cada fallo seguido', async () => {
    await registrarComoEmpresa(app, IDS.empresaA);
    const cola = new ColaFalsa();
    cola.falla = true;
    const despachador = despachadorCon(cola);
    const esperas: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      await adelantarReloj(admin);
      await despachador.publicarPendientes();
      esperas.push((await leerOutbox(admin))[0]?.espera_s ?? -1);
    }
    expect(esperas).toEqual([1, 2, 4, 8]);
  });

  it('si cae entre encolar y confirmar, al reintentar no duplica entregas ni trabajos', async () => {
    await registrarComoEmpresa(app, IDS.empresaA, 2);
    const cola = new ColaFalsa();
    const caida = new DespachadorOutbox(
      {
        ejecutar: (trabajo) =>
          worker.db.transaction(async (tx) => {
            await trabajo(tx);
            throw new Error('el proceso cayó antes del commit');
          }),
      },
      cola,
      (tipo) => SUSCRITOS[tipo] ?? [],
    );
    await expect(caida.publicarPendientes()).rejects.toThrow('cayó');
    expect(await leerEntregas(admin)).toEqual([]); // el consumidor no encontrará entrega: reintenta

    await despachadorCon(cola).publicarPendientes();
    expect(cola.recibidas).toHaveLength(4);
    expect(await leerEntregas(admin)).toHaveLength(4);
  });

  it('dos despachadores a la vez no toman el mismo evento (SKIP LOCKED)', async () => {
    await registrarComoEmpresa(app, IDS.empresaA, 40);
    const enviadas: string[] = [];
    const encolar = async (entregas: readonly Entrega[]) => {
      enviadas.push(...entregas.map((e) => `${e.eventoId}__${e.manejador}`));
      await new Promise((r) => setTimeout(r, 5));
    };
    const lenta: ColaEventos = { encolar, reencolar: encolar };
    const otro = conectarComoApp('gesthor_worker');
    const [a, b] = await Promise.all([
      despachadorCon(lenta).publicarPendientes(25),
      despachadorCon(lenta, otro).publicarPendientes(25),
    ]);
    await otro.pool.end();
    expect(a + b).toBe(40);
    expect(new Set(enviadas).size).toBe(enviadas.length);
  });
});
