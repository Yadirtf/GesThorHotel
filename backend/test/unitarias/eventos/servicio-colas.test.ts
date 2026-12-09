import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Configuracion } from '../../../src/compartido/infraestructura/configuracion/configuracion';
import { RegistroManejadores } from '../../../src/compartido/infraestructura/eventos/registro-manejadores';
import { ServicioColas } from '../../../src/compartido/infraestructura/eventos/servicio-colas';

const ejecutor = { ejecutar: vi.fn() };
const reportador = { reportarError: vi.fn(), reportarAlerta: vi.fn() };

describe('ServicioColas sin configurar', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['sin rol de despachador', null, 'redis://localhost:6379'],
    ['sin Redis', ejecutor, undefined],
  ])(
    '%s no arranca nada, solo avisa: los eventos esperan en la outbox',
    async (_, ej, urlRedis) => {
      const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const manejadores = new RegistroManejadores();
      const servicio = new ServicioColas(
        ej,
        { urlRedis } as Configuracion,
        reportador,
        manejadores,
      );
      servicio.onApplicationBootstrap();
      expect(aviso).toHaveBeenCalledWith(expect.stringContaining('Colas apagadas'));
      expect(ejecutor.ejecutar).not.toHaveBeenCalled();
      expect(() => manejadores.registrar({ nombre: 'a.b', tipos: [], manejar: vi.fn() })).toThrow();
      await expect(servicio.onApplicationShutdown()).resolves.toBeUndefined();
    },
  );
});
