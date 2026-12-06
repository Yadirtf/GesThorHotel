import { type ArgumentsHost, HttpException, Logger, NotFoundException } from '@nestjs/common';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ExcepcionPublica } from '../../../src/compartido/presentacion/filtros/excepcion-publica';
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

  it('muestra el mensaje de una ExcepcionPublica', () => {
    const { host, status, json } = crearHost();
    new FiltroErrores().catch(new ExcepcionPublica(409, 'La habitación 204 ya está ocupada'), host);
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      estado: 409,
      mensaje: 'La habitación 204 ya está ocupada',
    });
  });

  it('usa un mensaje genérico para otras excepciones HTTP (no refleja rutas ni detalles)', () => {
    const { host, status, json } = crearHost();
    new FiltroErrores().catch(new NotFoundException('Cannot GET /api/v1/<script>'), host);
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({ estado: 404, mensaje: 'No encontramos lo que buscas.' });
  });

  it('usa un mensaje genérico para estados sin texto propio', () => {
    const { host, json } = crearHost();
    new FiltroErrores().catch(new HttpException('detalle interno', 418), host);
    new FiltroErrores().catch(new HttpException('detalle interno', 503), host);
    expect(JSON.stringify(json.mock.calls)).not.toMatch(/detalle interno/);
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
