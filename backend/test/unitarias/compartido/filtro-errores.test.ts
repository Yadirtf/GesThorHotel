import { type ArgumentsHost, Logger, NotFoundException } from '@nestjs/common';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FiltroErrores } from '../../../src/compartido/presentacion/filtros/filtro-errores';

const crearHost = () => {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
};

describe('FiltroErrores', () => {
  beforeAll(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('respeta el estado de las excepciones HTTP', () => {
    const { host, status, json } = crearHost();
    new FiltroErrores().catch(new NotFoundException('No existe'), host);
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({ estado: 404, mensaje: 'No existe' });
  });

  it('oculta los detalles de errores inesperados', () => {
    const { host, status, json } = crearHost();
    new FiltroErrores().catch(new Error('SELECT * FROM secretos'), host);
    expect(status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(json.mock.calls)).not.toMatch(/secretos/);
  });

  it('también maneja valores que no son Error', () => {
    const { host, status } = crearHost();
    new FiltroErrores().catch('texto', host);
    expect(status).toHaveBeenCalledWith(500);
  });
});
