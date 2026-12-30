import { describe, expect, it, vi } from 'vitest';

import { crearClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { crearAlmacenTokenAcceso } from '@/compartido/infraestructura/http/token-acceso';

import { crearServicioSesionHttp } from './servicio-sesion-http';
import { traducirErrorSesion } from './traducir-error-sesion';

const URL_BASE = 'http://api.prueba.local';
const VENCE = '2026-12-15T12:10:00.000Z';
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

function armar(...respuestas: Response[]) {
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const r of respuestas) fetch.mockResolvedValueOnce(r);
  const token = crearAlmacenTokenAcceso();
  const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch, tokenAcceso: () => token.leer() });
  return { fetch, token, servicio: crearServicioSesionHttp(cliente, token) };
}
const llamada = (fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>, i: number) => {
  const [url, init] = fetch.mock.calls[i] ?? [];
  return { url, init, cabeceras: init?.headers as Record<string, string> };
};

describe('crearServicioSesionHttp', () => {
  it('entrar guarda el token en memoria y el cliente lo usa como Bearer en /yo', async () => {
    const { fetch, token, servicio } = armar(
      json({ estado: 'abierta', tokenAcceso: 'a.b.c', venceEn: VENCE }),
      json({ nombre: 'Ana', correo: 'ana@hotel.co', empresaId: 'e1', dispositivo: null }),
    );
    await expect(
      servicio.entrar({ identificador: 'ana@hotel.co', contrasena: 'x' }),
    ).resolves.toEqual({
      ok: true,
      valor: { tipo: 'abierta', venceEn: new Date(VENCE) },
    });
    expect(token.leer()).toBe('a.b.c');
    const entrar = llamada(fetch, 0);
    expect(entrar.url).toBe(`${URL_BASE}/api/v1/sesion`);
    expect(entrar.init?.credentials).toBe('include');
    expect(entrar.cabeceras['X-Gesthor-Csrf']).toBe('1');
    await servicio.perfil();
    const yo = llamada(fetch, 1);
    expect(yo.cabeceras['Authorization']).toBe('Bearer a.b.c');
    expect(yo.init?.credentials).toBe('same-origin');
  });

  it('renovar va sin cuerpo con la cookie; si falla olvida el token', async () => {
    const { fetch, token, servicio } = armar(
      json({ tokenAcceso: 't1', venceEn: VENCE }),
      json({ estado: 401, mensaje: 'Terminó', codigo: 'sesion.invalida' }, 401),
    );
    await servicio.renovar();
    expect(llamada(fetch, 0).init?.body).toBeUndefined();
    expect(token.leer()).toBe('t1');
    await expect(servicio.renovar()).resolves.toEqual({ ok: false, error: { tipo: 'terminada' } });
    expect(token.leer()).toBeNull();
  });

  it('confirmar lleva el token nuevo y nunca la cookie', async () => {
    const { fetch, token, servicio } = armar(new Response(null, { status: 204 }));
    token.guardar('t1');
    servicio.confirmar();
    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledOnce();
    });
    expect(llamada(fetch, 0).init?.credentials).toBe('same-origin');
    expect(new Headers(llamada(fetch, 0).init?.headers).get('Authorization')).toBe('Bearer t1');
  });

  it('cerrar acepta el 204 (y el 401 de una sesión que ya no existía) y olvida el token', async () => {
    const vacio = armar(new Response(null, { status: 204 }));
    vacio.token.guardar('t');
    await expect(vacio.servicio.cerrar()).resolves.toEqual({ ok: true, valor: undefined });
    expect(vacio.token.leer()).toBeNull();
    expect(llamada(vacio.fetch, 0).init?.credentials).toBe('include');
    const yaCerrada = armar(json({ estado: 401, mensaje: 'x', codigo: 'sesion.invalida' }, 401));
    await expect(yaCerrada.servicio.cerrar()).resolves.toMatchObject({ ok: true });
  });

  it('si la API no confirma el cierre, falla y no finge haber salido', async () => {
    const caido = armar();
    caido.fetch.mockRejectedValue(new TypeError('sin red'));
    caido.token.guardar('t');
    await expect(caido.servicio.cerrar()).resolves.toEqual({
      ok: false,
      error: { tipo: 'sin-conexion' },
    });
    expect(caido.token.leer()).toBe('t');
  });

  it('una fecha de vencimiento ilegible no se acepta', async () => {
    const { servicio, token } = armar(json({ tokenAcceso: 't', venceEn: 'mañana' }));
    await expect(servicio.renovar()).resolves.toEqual({ ok: false, error: { tipo: 'inesperado' } });
    expect(token.leer()).toBeNull();
  });
});

describe('traducirErrorSesion', () => {
  const respuesta = (estado: number, cuerpo?: unknown) =>
    traducirErrorSesion({ tipo: 'respuesta', estado, cuerpo });
  const api = (estado: number, codigo: string, mensaje = 'm') =>
    respuesta(estado, { estado, mensaje, codigo });

  it.each([
    [401, 'sesion.credenciales_invalidas', { tipo: 'credenciales' }],
    [429, 'sesion.bloqueada', { tipo: 'bloqueada', mensaje: 'm' }],
    [403, 'sesion.sin_acceso', { tipo: 'sin-acceso', mensaje: 'm' }],
    [409, 'sesion.elegir_empresa', { tipo: 'elegir-empresa' }],
    [409, 'sesion.reintentar', { tipo: 'reintentar' }],
    [401, 'sesion.invalida', { tipo: 'terminada' }],
    [503, 'sesion.no_configurada', { tipo: 'no-disponible' }],
    [403, 'sesion.origen', { tipo: 'inesperado' }],
  ])('%i %s', (estado, codigo, esperado) => {
    expect(api(estado, codigo)).toEqual(esperado);
  });

  it('sin código: 429 es el límite general, 503 no disponible, 401 terminada; sin red, sin conexión', () => {
    expect(respuesta(429).tipo).toBe('bloqueada');
    expect(respuesta(503)).toEqual({ tipo: 'no-disponible' });
    expect(respuesta(401)).toEqual({ tipo: 'terminada' });
    expect(respuesta(500)).toEqual({ tipo: 'inesperado' });
    expect(traducirErrorSesion({ tipo: 'tiempo-agotado', tiempoLimiteMs: 1 })).toEqual({
      tipo: 'sin-conexion',
    });
    expect(traducirErrorSesion({ tipo: 'formato' })).toEqual({ tipo: 'inesperado' });
  });
});
