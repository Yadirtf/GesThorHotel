import { describe, expect, it, vi } from 'vitest';

import { z } from 'zod';

import { crearClienteHttp } from './cliente-http';

const URL_BASE = 'http://api.prueba.local';
const REGISTRO = '/api/v1/empresas/registro';
/** Igual al componente RegistroEmpresaCreado del contrato: el cliente exige esa igualdad. */
const esquemaCreado = z.object({ empresaId: z.string(), sedeId: z.string() });
const CUERPO = {
  empresa: { nit: '800197268', razonSocial: 'Hotel Prueba S.A.S.' },
  sede: { nombre: 'Hotel Prueba', ciudad: 'Medellín' },
  dueno: { nombre: 'Ana Gómez', correo: 'ana@hotel.co', contrasena: 'una frase larga' },
};

function respuestaJson(cuerpo: unknown, estado = 201): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('crearClienteHttp().enviar', () => {
  it('hace POST con el cuerpo en JSON y devuelve la respuesta validada', async () => {
    const fetchSimulado = vi
      .fn<typeof fetch>()
      .mockResolvedValue(respuestaJson({ empresaId: 'e1', sedeId: 's1' }));
    const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch: fetchSimulado });

    await expect(cliente.enviar(REGISTRO, CUERPO, esquemaCreado)).resolves.toEqual({
      ok: true,
      valor: { empresaId: 'e1', sedeId: 's1' },
    });
    const [url, opciones] = fetchSimulado.mock.calls[0] ?? [];
    expect(url).toBe(`${URL_BASE}${REGISTRO}`);
    expect(opciones?.method).toBe('POST');
    expect(opciones?.body).toBe(JSON.stringify(CUERPO));
    expect((opciones?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('entrega el cuerpo de un 409 sin validar para que la funcionalidad lo interprete', async () => {
    const cuerpoError = { estado: 409, mensaje: 'Ya existe', codigo: 'registro.nit_registrado' };
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: vi.fn<typeof fetch>().mockResolvedValue(respuestaJson(cuerpoError, 409)),
    });

    await expect(cliente.enviar(REGISTRO, CUERPO, esquemaCreado)).resolves.toEqual({
      ok: false,
      error: { tipo: 'respuesta', estado: 409, cuerpo: cuerpoError },
    });
  });

  it('devuelve fallo de formato si el 201 no cumple el esquema', async () => {
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: vi.fn<typeof fetch>().mockResolvedValue(respuestaJson({ otra: 'cosa' })),
    });

    await expect(cliente.enviar(REGISTRO, CUERPO, esquemaCreado)).resolves.toEqual({
      ok: false,
      error: { tipo: 'formato' },
    });
  });

  it('al salir de la página el envío termina, sin llevar la sesión si la ruta es pública', async () => {
    const fetchSimulado = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 204 }));
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: fetchSimulado,
      tokenAcceso: () => 'secreto',
    });
    await expect(
      cliente.enviar('/api/v1/conversion/pasos', { paso: 'armador-cuenta' }, z.undefined(), {
        publica: true,
        alSalir: true,
      }),
    ).resolves.toEqual({ ok: true, valor: undefined });
    const opciones = fetchSimulado.mock.calls[0]?.[1];
    expect(opciones?.keepalive).toBe(true);
    expect(opciones?.headers).not.toHaveProperty('Authorization');
  });

  it('un GET no manda cuerpo ni Content-Type', async () => {
    const fetchSimulado = vi.fn<typeof fetch>().mockResolvedValue(respuestaJson({ estado: 'ok' }));
    const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch: fetchSimulado });
    await cliente.obtener('/api/v1/salud/vivo', z.object({ estado: z.literal('ok') }));
    const opciones = fetchSimulado.mock.calls[0]?.[1];
    expect(opciones?.body).toBeUndefined();
    expect(opciones?.headers).not.toHaveProperty('Content-Type');
  });
});
