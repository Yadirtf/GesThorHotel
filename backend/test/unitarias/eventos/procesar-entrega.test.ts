import { describe, expect, it, vi } from 'vitest';
import {
  EntregaAbandonada,
  EntregaNoDisponible,
  FalloAlProcesarEntrega,
} from '../../../src/compartido/aplicacion/eventos/errores-entrega';
import { ProcesarEntrega } from '../../../src/compartido/aplicacion/eventos/procesar-entrega';
import type {
  EstadoEntrega,
  EventoPublicado,
  RegistroEntregas,
} from '../../../src/compartido/aplicacion/puertos/eventos';

const evento: EventoPublicado = {
  id: '11111111-1111-4111-8111-111111111111',
  empresaId: 'aaaaaaaa-0000-4000-8000-000000000001',
  sedeId: 'aaaaaaaa-0000-4000-8000-0000000000a1',
  usuarioId: '99999999-9999-4999-8999-999999999999',
  tipo: 'reservas.creada',
  version: 1,
  ocurridoEn: new Date('2026-12-09T10:00:00Z'),
  carga: { reservaId: 'r1' },
};
const entrega = { eventoId: evento.id, manejador: 'facturacion.facturar' };
const reclamada = (intento = 1): EstadoEntrega => ({
  estado: 'reclamada',
  evento,
  intento,
  reclamo: 'r1',
});

function preparar(estado: EstadoEntrega, manejar = vi.fn(() => Promise.resolve())) {
  const registro = {
    reclamar: vi.fn(() => Promise.resolve(estado)),
    marcarProcesada: vi.fn(() => Promise.resolve()),
    anotarFallo: vi.fn(() => Promise.resolve()),
    abandonar: vi.fn(() => Promise.resolve()),
  } satisfies RegistroEntregas;
  const reportador = { reportarError: vi.fn(), reportarAlerta: vi.fn() };
  const manejador = { nombre: entrega.manejador, tipos: ['reservas.creada'], manejar };
  const procesar = new ProcesarEntrega([manejador], registro, reportador, 3);
  return { registro, reportador, manejar, procesar };
}

describe('ProcesarEntrega', () => {
  it('reclama la entrega, entrega el evento de la base y la marca procesada', async () => {
    const { procesar, manejar, registro } = preparar(reclamada(2));
    await procesar.ejecutar(entrega);
    expect(manejar).toHaveBeenCalledWith(evento);
    expect(registro.marcarProcesada).toHaveBeenCalledWith(entrega, reclamada(2));
  });

  it('una entrega terminada no vuelve a ejecutarse', async () => {
    const { procesar, manejar } = preparar({ estado: 'terminada' });
    await procesar.ejecutar(entrega);
    expect(manejar).not.toHaveBeenCalled();
  });

  it.each(['sin-confirmar', 'ocupada'] as const)(
    '%s: no llama a nadie y pide reintentar',
    async (e) => {
      const { procesar, manejar } = preparar({ estado: e });
      await expect(procesar.ejecutar(entrega)).rejects.toEqual(new EntregaNoDisponible(e));
      expect(manejar).not.toHaveBeenCalled();
    },
  );

  it('un manejador que esta instancia no conoce se reintenta, sin tocar la base', async () => {
    const { procesar, registro } = preparar(reclamada());
    await expect(procesar.ejecutar({ ...entrega, manejador: 'otro.nuevo' })).rejects.toEqual(
      new EntregaNoDisponible('sin-manejador'),
    );
    expect(registro.reclamar).not.toHaveBeenCalled();
  });

  it('si el manejador falla anota el intento con el error saneado y lanza para reintentar', async () => {
    const manejar = vi.fn(() =>
      Promise.reject(new Error('CONTA en https://u:p@conta.co no responde')),
    );
    const { procesar, registro } = preparar(reclamada(2), manejar);
    await expect(procesar.ejecutar(entrega)).rejects.toBeInstanceOf(FalloAlProcesarEntrega);
    expect(registro.anotarFallo).toHaveBeenCalledWith(
      entrega,
      reclamada(2),
      'Error: CONTA en [url] no responde',
    );
  });

  it('un tipo que el manejador ya no escucha cuenta como fallo', async () => {
    const { procesar, registro, manejar } = preparar({
      estado: 'reclamada',
      evento: { ...evento, tipo: 'otros.cosa' },
      intento: 1,
      reclamo: 'r1',
    });
    await expect(procesar.ejecutar(entrega)).rejects.toBeInstanceOf(FalloAlProcesarEntrega);
    expect(manejar).not.toHaveBeenCalled();
    expect(registro.anotarFallo).toHaveBeenCalled();
  });

  it('en el último intento contado por la base abandona y avisa solo con ids', async () => {
    const manejar = vi.fn(() => Promise.reject(new Error('sigue caído')));
    const { procesar, registro, reportador } = preparar(reclamada(3), manejar);
    await expect(procesar.ejecutar(entrega)).rejects.toBeInstanceOf(EntregaAbandonada);
    expect(registro.abandonar).toHaveBeenCalledWith(entrega, 'Error: sigue caído', reclamada(3));
    expect(registro.anotarFallo).not.toHaveBeenCalled();
    expect(reportador.reportarAlerta).toHaveBeenCalledWith('Entrega de evento abandonada', {
      ...entrega,
      motivo: 'Error',
    });
  });

  it('avisa aunque la base falle al abandonar', async () => {
    const { procesar, registro, reportador } = preparar(reclamada());
    registro.abandonar.mockRejectedValueOnce(new Error('base caída'));
    await expect(procesar.abandonar(entrega, new EntregaNoDisponible('ocupada'))).rejects.toThrow();
    expect(reportador.reportarAlerta).toHaveBeenCalledWith(
      'Entrega de evento abandonada',
      expect.objectContaining({ motivo: 'EntregaNoDisponible' }),
    );
  });
});
