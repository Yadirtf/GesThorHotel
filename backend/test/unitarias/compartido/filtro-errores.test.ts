import { type ArgumentsHost, HttpException, Logger, NotFoundException } from '@nestjs/common';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ServicioSaturado } from '../../../src/compartido/aplicacion/concurrencia/servicio-saturado';
import { ExcepcionPublica } from '../../../src/compartido/presentacion/filtros/excepcion-publica';
import { FiltroErrores } from '../../../src/compartido/presentacion/filtros/filtro-errores';

const crearHost = (peticion: object = {}) => {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const setHeader = vi.fn();
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status, setHeader }),
      getRequest: () => peticion,
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json, setHeader };
};

const reportador = { reportarError: vi.fn(), reportarAlerta: vi.fn() };

describe('FiltroErrores', () => {
  beforeAll(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('muestra el mensaje de una ExcepcionPublica', () => {
    const { host, status, json } = crearHost();
    new FiltroErrores(reportador).catch(
      new ExcepcionPublica(409, 'La habitación 204 ya está ocupada'),
      host,
    );
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      estado: 409,
      mensaje: 'La habitación 204 ya está ocupada',
    });
  });

  it('usa un mensaje genérico para otras excepciones HTTP (no refleja rutas ni detalles)', () => {
    const { host, status, json } = crearHost();
    new FiltroErrores(reportador).catch(new NotFoundException('Cannot GET /api/v1/<script>'), host);
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({ estado: 404, mensaje: 'No encontramos lo que buscas.' });
  });

  it('usa un mensaje genérico para estados sin texto propio', () => {
    const { host, json } = crearHost();
    new FiltroErrores(reportador).catch(new HttpException('detalle interno', 418), host);
    new FiltroErrores(reportador).catch(new HttpException('detalle interno', 503), host);
    expect(JSON.stringify(json.mock.calls)).not.toMatch(/detalle interno/);
  });

  it('oculta los detalles de errores inesperados', () => {
    const { host, status, json } = crearHost();
    new FiltroErrores(reportador).catch(new Error('SELECT * FROM secretos'), host);
    expect(status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(json.mock.calls)).not.toMatch(/secretos/);
  });

  it('una escritura rechazada con el módulo apagado es un 403 claro y se reporta como defecto', () => {
    const { host, status, json } = crearHost({ acceso: { soloLectura: true } });
    const propio = { reportarError: vi.fn(), reportarAlerta: vi.fn() };
    new FiltroErrores(propio).catch(Object.assign(new Error('UPDATE'), { code: '25006' }), host);
    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ codigo: 'modulo.solo_lectura', estado: 403 }),
    );
    expect(propio.reportarError).toHaveBeenCalledTimes(1);
  });

  it('reporta solo los errores no controlados, no los HTTP esperables', () => {
    const { host } = crearHost();
    const propio = { reportarError: vi.fn(), reportarAlerta: vi.fn() };
    const error = new Error('caída');
    new FiltroErrores(propio).catch(new NotFoundException(), host);
    new FiltroErrores(propio).catch(new ExcepcionPublica(409, 'Ocupada'), host);
    new FiltroErrores(propio).catch(error, host);
    expect(propio.reportarError).toHaveBeenCalledExactlyOnceWith(error);
  });

  it('también maneja valores que no son Error', () => {
    const { host, status } = crearHost();
    new FiltroErrores(reportador).catch('texto', host);
    expect(status).toHaveBeenCalledWith(500);
  });

  it('una instancia saturada responde 503 reintentable con Retry-After y no lo reporta', () => {
    const { host, status, json, setHeader } = crearHost();
    reportador.reportarError.mockClear();
    new FiltroErrores(reportador).catch(new ServicioSaturado(2), host);
    expect(status).toHaveBeenCalledWith(503);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '2');
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ codigo: 'servicio.saturado' }));
    expect(reportador.reportarError).not.toHaveBeenCalled();
  });
});
