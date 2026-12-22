import { describe, expect, it, vi } from 'vitest';
import type { TipoEvento } from '../../../src/compartido/dominio/tipos-evento';
import type { EjecutorPlataforma } from '../../../src/compartido/infraestructura/base-datos/ejecutor-plataforma';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { DespachadorOutbox } from '../../../src/compartido/infraestructura/eventos/despachador-outbox';
import { ReconciliadorOutbox } from '../../../src/compartido/infraestructura/eventos/reconciliador-outbox';
import { registrarEventos } from '../../../src/compartido/infraestructura/eventos/registrar-eventos';
import { RegistroEntregasPg } from '../../../src/compartido/infraestructura/eventos/registro-entregas-pg';

/**
 * Lo que de verdad prueba estos adaptadores es test/integracion/eventos (PostgreSQL real). Aquí solo
 * se fija el flujo de llamadas que no depende de la base.
 */
function transaccionFalsa(filas: Record<string, unknown>[] = []) {
  const execute = vi.fn(() => Promise.resolve({ rows: filas }));
  const tx = { execute } as unknown as Transaccion;
  const ejecutor: EjecutorPlataforma = { ejecutar: (trabajo) => trabajo(tx) };
  return { execute, ejecutor, tx };
}

const entrega = { eventoId: 'e', manejador: 'm.n' };

describe('adaptadores de PostgreSQL de los eventos', () => {
  it('registrarEventos no consulta si no hay eventos y hace un solo INSERT por lote', async () => {
    const { execute, tx } = transaccionFalsa();
    await registrarEventos(tx, []);
    expect(execute).not.toHaveBeenCalled();
    const evento = { tipo: 'a.b' as TipoEvento, carga: { n: 1n }, ocurridoEn: new Date() };
    await registrarEventos(tx, [evento, { ...evento, version: 2 }]);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('el registro de entregas distingue reclamada, terminada, ocupada y sin confirmar', async () => {
    const fila = {
      id: 'e',
      tipo: 'a.b',
      version: 1,
      carga: {},
      ocurrido_en: '2026-12-09T10:00:00Z',
      intento: 2,
      reclamo_id: 'r',
    };
    const reclamada = new RegistroEntregasPg(transaccionFalsa([fila]).ejecutor);
    expect(await reclamada.reclamar(entrega)).toMatchObject({ estado: 'reclamada', intento: 2 });
    const consultas = (respuestas: Record<string, unknown>[][]) => {
      const execute = vi.fn(() => Promise.resolve({ rows: respuestas.shift() ?? [] }));
      const tx = { execute } as unknown as Transaccion;
      return { execute, registro: new RegistroEntregasPg({ ejecutar: (t) => t(tx) }) };
    };
    expect(await consultas([[], [{ terminada: true }]]).registro.reclamar(entrega)).toEqual({
      estado: 'terminada',
    });
    expect(await consultas([[], [{ terminada: false }]]).registro.reclamar(entrega)).toEqual({
      estado: 'ocupada',
    });
    const { execute, registro } = consultas([[], []]);
    expect(await registro.reclamar(entrega)).toEqual({ estado: 'sin-confirmar' });
    // Sin fila actualizada (el reclamo ya no es suyo) no anota intento.
    await registro.marcarProcesada(entrega, { reclamo: 'r', intento: 1 });
    await registro.anotarFallo(entrega, { reclamo: 'r', intento: 2 }, 'x'.repeat(900));
    await registro.abandonar(entrega, 'x');
    await registro.abandonar(entrega, 'x', { reclamo: 'r', intento: 3 });
    expect(execute).toHaveBeenCalledTimes(6);
  });

  it('despachador y reconciliador no encolan nada si no hay pendientes', async () => {
    const { execute, ejecutor } = transaccionFalsa([]);
    const cola = { encolar: vi.fn(), reencolar: vi.fn() };
    expect(await new DespachadorOutbox(ejecutor, cola, () => []).publicarPendientes()).toBe(0);
    expect(await new ReconciliadorOutbox(ejecutor, cola).reencolarPerdidas()).toBe(0);
    expect(cola.encolar).not.toHaveBeenCalled();
    expect(cola.reencolar).not.toHaveBeenCalled();
    expect(execute).toHaveBeenCalledTimes(2);
  });
});
