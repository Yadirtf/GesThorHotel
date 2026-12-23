import { describe, expect, it, vi } from 'vitest';

import { z } from 'zod';

import { crearClienteHttp } from './cliente-http';

const URL_BASE = 'http://api.prueba.local';
const esquemaRoles = z.object({
  roles: z.array(
    z.object({
      sedeId: z.string(),
      rol: z.enum([
        'administrador',
        'recepcion',
        'ama-de-llaves',
        'camarera',
        'mantenimiento',
        'contador',
      ]),
    }),
  ),
});

function respuesta(cuerpo: unknown, estado = 200): Response {
  return new Response(estado === 204 ? null : JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json' },
  });
}

function cabeceras(llamada: Parameters<typeof fetch> | undefined): Record<string, string> {
  return (llamada?.[1]?.headers ?? {}) as Record<string, string>;
}

describe('cliente HTTP: PUT, parámetros en POST y sede activa', () => {
  it('actualizar hace PATCH con la cabecera anti-CSRF y valida la respuesta', async () => {
    const sede = {
      sedeId: 's1',
      nombre: 'Playa',
      municipio: null,
      rnt: null,
      estado: 'activa' as const,
    };
    const fetchSimulado = vi.fn<typeof fetch>().mockResolvedValue(respuesta(sede));
    const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch: fetchSimulado });
    const esquemaSede = z.object({
      sedeId: z.string(),
      nombre: z.string(),
      municipio: z.object({ codigo: z.string(), nombre: z.string() }).nullable(),
      rnt: z.string().nullable(),
      estado: z.enum(['activa', 'inactiva']),
    });
    const r = await cliente.actualizar('/api/v1/sedes/{sedeId}', { rnt: null }, esquemaSede, {
      parametros: { sedeId: 's1' },
    });
    expect(r).toEqual({ ok: true, valor: sede });
    const [url, opciones] = fetchSimulado.mock.calls[0] ?? [];
    expect(url).toBe(`${URL_BASE}/api/v1/sedes/s1`);
    expect(opciones?.method).toBe('PATCH');
    expect(opciones?.body).toBe('{"rnt":null}');
    expect(cabeceras(fetchSimulado.mock.calls[0])['X-Gesthor-Csrf']).toBe('1');
  });

  it('reemplazar hace PUT a la ruta con su parámetro codificado y valida la respuesta', async () => {
    const roles = [{ sedeId: 's1', rol: 'recepcion' as const }];
    const fetchSimulado = vi.fn<typeof fetch>().mockResolvedValue(respuesta({ roles }));
    const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch: fetchSimulado });

    const r = await cliente.reemplazar(
      '/api/v1/equipo/{miembroId}/roles',
      { roles },
      esquemaRoles,
      {
        parametros: { miembroId: '../m1' },
      },
    );

    expect(r).toEqual({ ok: true, valor: { roles } });
    const [url, opciones] = fetchSimulado.mock.calls[0] ?? [];
    expect(url).toBe(`${URL_BASE}/api/v1/equipo/%2E%2E%2Fm1/roles`);
    expect(opciones?.method).toBe('PUT');
    expect(opciones?.credentials).toBe('same-origin');
    expect(cabeceras(fetchSimulado.mock.calls[0])['X-Gesthor-Csrf']).toBe('1');
  });

  it('enviar arma la ruta con parámetros y acepta un 204 sin cuerpo', async () => {
    const fetchSimulado = vi.fn<typeof fetch>().mockResolvedValue(respuesta(null, 204));
    const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch: fetchSimulado });

    const r = await cliente.enviar(
      '/api/v1/equipo/{miembroId}/desactivar',
      undefined,
      z.undefined(),
      {
        parametros: { miembroId: 'm1' },
      },
    );

    expect(r).toEqual({ ok: true, valor: undefined });
    expect(fetchSimulado.mock.calls[0]?.[0]).toBe(`${URL_BASE}/api/v1/equipo/m1/desactivar`);
  });

  it('eliminar hace DELETE sin cuerpo, con la cabecera anti-CSRF, y entrega el error tal cual', async () => {
    const fetchSimulado = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(respuesta(null, 204))
      .mockResolvedValueOnce(respuesta({ estado: 409 }, 409));
    const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch: fetchSimulado });
    const eliminar = () =>
      cliente.eliminar('/api/v1/pisos/{pisoId}', { parametros: { pisoId: 'p1' } });
    expect(await eliminar()).toEqual({ ok: true, valor: undefined });
    const [url, opciones] = fetchSimulado.mock.calls[0] ?? [];
    expect([url, opciones?.method]).toEqual([`${URL_BASE}/api/v1/pisos/p1`, 'DELETE']);
    expect(opciones).not.toHaveProperty('body');
    expect(cabeceras(fetchSimulado.mock.calls[0])['X-Gesthor-Csrf']).toBe('1');
    expect(await eliminar()).toMatchObject({ ok: false, error: { estado: 409 } });
  });

  it('manda la sede activa solo si hay una elegida y hay sesión', async () => {
    let sede: string | null = null;
    const fetchSimulado = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(respuesta({ estado: 'ok' })));
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: fetchSimulado,
      tokenAcceso: () => 'token',
      sedeActiva: () => sede,
    });
    const esquema = z.object({ estado: z.literal('ok') });

    await cliente.obtener('/api/v1/salud/vivo', esquema);
    sede = 'sede-1';
    await cliente.obtener('/api/v1/salud/vivo', esquema);

    expect(cabeceras(fetchSimulado.mock.calls[0])).not.toHaveProperty('X-Gesthor-Sede');
    expect(cabeceras(fetchSimulado.mock.calls[1])['X-Gesthor-Sede']).toBe('sede-1');
    expect(cabeceras(fetchSimulado.mock.calls[1])).not.toHaveProperty('X-Gesthor-Csrf');
  });

  it('una ruta pública no lleva el token ni la sede aunque haya sesión', async () => {
    const fetchSimulado = vi.fn<typeof fetch>().mockResolvedValue(respuesta({ usuario: null }));
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: fetchSimulado,
      tokenAcceso: () => 'token',
      sedeActiva: () => 'sede-1',
    });
    await cliente.enviar(
      '/api/v1/invitaciones/consultar',
      { token: 'x' },
      z.object({
        empresa: z.string(),
        nombre: z.string(),
        usuario: z.string(),
        venceEn: z.string(),
        roles: z.array(z.object({ sede: z.string(), rol: z.string() })),
      }),
      { publica: true },
    );
    const enviadas = cabeceras(fetchSimulado.mock.calls[0]);
    expect(enviadas).not.toHaveProperty('Authorization');
    expect(enviadas).not.toHaveProperty('X-Gesthor-Sede');
  });

  it('sin sesión no manda la sede aunque haya una elegida', async () => {
    const fetchSimulado = vi.fn<typeof fetch>().mockResolvedValue(respuesta({ estado: 'ok' }));
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: fetchSimulado,
      tokenAcceso: () => null,
      sedeActiva: () => 'sede-1',
    });
    await cliente.obtener('/api/v1/salud/vivo', z.object({ estado: z.literal('ok') }));
    expect(cabeceras(fetchSimulado.mock.calls[0])).not.toHaveProperty('X-Gesthor-Sede');
  });
});
