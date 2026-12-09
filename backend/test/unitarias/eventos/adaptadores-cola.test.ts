import { type Job, type Queue, UnrecoverableError } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import {
  EntregaAbandonada,
  EntregaNoDisponible,
} from '../../../src/compartido/aplicacion/eventos/errores-entrega';
import type { ProcesarEntrega } from '../../../src/compartido/aplicacion/eventos/procesar-entrega';
import {
  ColaEventosBullMq,
  type DatosTrabajo,
  esperaReintento,
  OPCIONES_TRABAJO,
} from '../../../src/compartido/infraestructura/eventos/cola-bullmq';
import {
  aEntrega,
  procesarTrabajo,
} from '../../../src/compartido/infraestructura/eventos/consumidor-bullmq';
import {
  RegistroManejadores,
  suscripciones,
} from '../../../src/compartido/infraestructura/eventos/registro-manejadores';

const entrega = {
  eventoId: '11111111-1111-4111-8111-111111111111',
  manejador: 'facturacion.facturar',
};
const manejador = (nombre: string, tipos = ['reservas.creada']) => ({
  nombre,
  tipos,
  manejar: () => Promise.resolve(),
});

describe('Adaptadores de la cola', () => {
  it('encola solo ids, con un id de trabajo por evento y manejador', async () => {
    const addBulk = vi.fn(() => Promise.resolve());
    const cola = new ColaEventosBullMq({ addBulk } as unknown as Queue<DatosTrabajo>);
    await cola.encolar([]);
    expect(addBulk).not.toHaveBeenCalled();
    await cola.encolar([entrega]);
    expect(addBulk).toHaveBeenCalledWith([
      {
        name: entrega.manejador,
        data: entrega,
        opts: { ...OPCIONES_TRABAJO, jobId: `${entrega.eventoId}__${entrega.manejador}` },
      },
    ]);
  });

  it('reintenta con espera exponencial de 2 s hasta 1 h: unas 15 horas en total', () => {
    expect([1, 2, 3, 12, 13, 40].map(esperaReintento)).toEqual([
      2_000, 4_000, 8_000, 3_600_000, 3_600_000, 3_600_000,
    ]);
    const intentos = OPCIONES_TRABAJO.attempts ?? 0;
    const total = Array.from({ length: intentos - 1 }, (_, i) => esperaReintento(i + 1));
    const horas = total.reduce((a, b) => a + b, 0) / 3_600_000;
    expect(horas).toBeGreaterThan(14);
    expect(horas).toBeLessThan(17);
  });

  it('el trabajo solo acepta ids y su id debe ser el de su entrega', () => {
    const id = `${entrega.eventoId}__${entrega.manejador}`;
    expect(aEntrega({ id, data: entrega })).toEqual(entrega);
    for (const trabajo of [
      { id, data: { ...entrega, empresaId: 'otra' } },
      { id, data: { ...entrega, eventoId: 'no-es-uuid' } },
      { id, data: { ...entrega, manejador: 'Con\nsalto' } },
      { id: 'copia-1', data: entrega },
    ]) {
      expect(() => aEntrega(trabajo)).toThrow(UnrecoverableError);
    }
  });

  it('abandona solo en el último intento de la cola si la entrega nunca estuvo disponible', async () => {
    const id = `${entrega.eventoId}__${entrega.manejador}`;
    const trabajo = (attemptsMade: number) =>
      ({ id, data: entrega, attemptsMade, opts: { attempts: 1 } }) as unknown as Job<DatosTrabajo>;
    const noDisponible = new EntregaNoDisponible('sin-confirmar');
    const procesar = {
      ejecutar: vi.fn(() => Promise.reject(noDisponible)),
      abandonar: vi.fn(() => Promise.resolve()),
    };
    const p = procesar as unknown as ProcesarEntrega;
    await expect(procesarTrabajo(trabajo(0), p)).rejects.toBe(noDisponible); // ignora opts de Redis
    expect(procesar.abandonar).not.toHaveBeenCalled();
    await expect(procesarTrabajo(trabajo(24), p)).rejects.toBe(noDisponible);
    expect(procesar.abandonar).toHaveBeenCalledWith(entrega, noDisponible);
    procesar.ejecutar.mockRejectedValueOnce(new EntregaAbandonada());
    await expect(procesarTrabajo(trabajo(0), p)).rejects.toBeInstanceOf(UnrecoverableError);
    procesar.ejecutar.mockRejectedValueOnce(new Error('manejador'));
    await expect(procesarTrabajo(trabajo(24), p)).rejects.toThrow('manejador');
    expect(procesar.abandonar).toHaveBeenCalledTimes(1);
  });

  it('el registro exige nombres <modulo>.<reaccion> únicos y se cierra al arrancar', () => {
    const registro = new RegistroManejadores();
    registro.registrar(manejador('facturacion.facturar'));
    expect(() => registro.registrar(manejador('facturacion.facturar'))).toThrow(/Ya hay/);
    expect(() => registro.registrar(manejador('Facturar'))).toThrow(/inválido/);
    expect(registro.cerrar().map((m) => m.nombre)).toEqual(['facturacion.facturar']);
    expect(() => registro.registrar(manejador('correo.avisar'))).toThrow(/onModuleInit/);
  });

  it('las suscripciones dan los manejadores de cada tipo', () => {
    const suscritos = suscripciones([
      manejador('a.uno', ['x.creado', 'x.borrado']),
      manejador('b.dos', ['x.creado']),
    ]);
    expect(suscritos('x.creado')).toEqual(['a.uno', 'b.dos']);
    expect(suscritos('x.borrado')).toEqual(['a.uno']);
    expect(suscritos('y.otro')).toEqual([]);
  });
});

describe('ColaEventosBullMq con Redis que no responde', () => {
  it('falla pasado el límite en vez de colgar la transacción del despachador', async () => {
    const addBulk = vi.fn(() => new Promise<never>(() => undefined));
    const cola = new ColaEventosBullMq(
      { addBulk } as unknown as Queue<DatosTrabajo>,
      OPCIONES_TRABAJO,
      20,
    );
    await expect(
      cola.encolar([{ eventoId: '11111111-1111-4111-8111-111111111111', manejador: 'a.b' }]),
    ).rejects.toThrow('no respondió a tiempo');
  });
});

describe('ColaEventosBullMq.reencolar', () => {
  it('borra el trabajo viejo si está fallido o terminado y deja los que siguen en la cola', async () => {
    const quitar = vi.fn(() => Promise.resolve());
    const estados: Record<string, string> = { a: 'failed', b: 'completed', c: 'delayed' };
    const getJob = vi.fn((id: string) => {
      if (id.startsWith('e-')) return Promise.reject(new SyntaxError('JSON roto'));
      const estado = estados[id.split('-')[0] ?? ''];
      return Promise.resolve(
        estado ? { getState: () => Promise.resolve(estado), remove: quitar } : undefined,
      );
    });
    const addBulk = vi.fn((trabajos: unknown[]) => Promise.resolve(trabajos));
    const remove = vi.fn(() => Promise.resolve(1));
    const cola = new ColaEventosBullMq({
      getJob,
      addBulk,
      remove,
    } as unknown as Queue<DatosTrabajo>);
    const de = (letra: string) => ({ eventoId: `${letra}-x`, manejador: 'a.b' });
    await cola.reencolar([de('a'), de('b'), de('c'), de('d'), de('e')]);
    expect(quitar).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenCalledWith('e-x__a.b'); // el corrupto se borra por id
    expect(addBulk.mock.calls[0]?.[0]).toHaveLength(5); // y no frena al resto
  });
});
