import { describe, expect, it } from 'vitest';
import { crearAppBase } from '../src/index.js';
import { RegistroEnMemoria } from './dobles.js';

function app() {
  const registro = new RegistroEnMemoria();
  const base = crearAppBase(registro);
  base.get('/ok', (c) => c.json({ ok: true }));
  base.get('/falla', () => {
    throw new Error('detalle secreto: postgres://usuario:clave@host');
  });
  base.post('/eco', async (c) => c.text(await c.req.text()));
  return { base, registro };
}

describe('crearAppBase', () => {
  it('responde con cabeceras de seguridad estrictas y un id de petición', async () => {
    const r = await app().base.request('/ok');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(r.headers.get('strict-transport-security')).toContain('max-age=63072000');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    expect(r.headers.get('x-id-peticion')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('una ruta desconocida devuelve 404 en JSON', async () => {
    const r = await app().base.request('/no-existe');
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({
      estado: 404,
      codigo: 'no-encontrado',
      mensaje: 'Recurso no encontrado.',
    });
  });

  it('un error no controlado devuelve 500 sin filtrar el detalle y lo registra sin el mensaje', async () => {
    const { base, registro } = app();
    const r = await base.request('/falla');
    expect(r.status).toBe(500);
    const texto = await r.text();
    expect(texto).not.toContain('postgres');
    expect(JSON.parse(texto)).toMatchObject({ codigo: 'error-interno' });
    expect(registro.lineas).toHaveLength(1);
    expect(JSON.stringify(registro.lineas)).not.toContain('clave');
  });

  it('rechaza cuerpos de más de 1 MiB con 413', async () => {
    const r = await app().base.request('/eco', { method: 'POST', body: 'x'.repeat(1_048_577) });
    expect(r.status).toBe(413);
    expect(await r.json()).toMatchObject({ codigo: 'cuerpo-demasiado-grande' });
  });
});
