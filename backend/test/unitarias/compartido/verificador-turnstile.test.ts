import { describe, expect, it, vi } from 'vitest';
import {
  URL_SITEVERIFY,
  VerificadorSinTurnstile,
  VerificadorTurnstile,
} from '../../../src/compartido/infraestructura/verificacion-humana/verificador-turnstile';

const SECRETO = '0x4AAAAAAAsecreto_de_prueba';
const respuestaOk = { success: true, hostname: 'app.hotel.co', action: 'registro' };

const armar = (respuesta: () => Promise<Response>) => {
  const pedir = vi.fn<typeof fetch>(respuesta);
  const avisos = { warn: vi.fn() };
  const verificador = new VerificadorTurnstile({
    secreto: SECRETO,
    hosts: ['app.hotel.co'],
    avisos,
    pedir,
  });
  return { verificador, pedir, avisos };
};
const json =
  (cuerpo: unknown, estado = 200) =>
  () =>
    Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado }));

describe('VerificadorTurnstile', () => {
  it('envía secreto, token e IP a siteverify y acepta un token válido de esa acción y host', async () => {
    const { verificador, pedir } = armar(json(respuestaOk));
    expect(await verificador.verificar('token-ok', '203.0.113.7', 'registro')).toBe(true);
    const [url, opciones] = pedir.mock.calls[0] ?? [];
    expect(url).toBe(URL_SITEVERIFY);
    const cuerpo = opciones?.body as URLSearchParams;
    expect(Object.fromEntries(cuerpo)).toEqual({
      secret: SECRETO,
      response: 'token-ok',
      remoteip: '203.0.113.7',
    });
  });

  it.each([
    ['fallido', { ...respuestaOk, success: false }],
    ['de otra acción', { ...respuestaOk, action: 'sesion' }],
    ['de otro sitio', { ...respuestaOk, hostname: 'atacante.co' }],
    ['sin host', { success: true, action: 'registro' }],
  ])('rechaza un token %s', async (_caso, cuerpo) => {
    const { verificador } = armar(json(cuerpo));
    expect(await verificador.verificar('token', '203.0.113.7', 'registro')).toBe(false);
  });

  it('no llama a Cloudflare sin token o con uno larguísimo', async () => {
    const { verificador, pedir } = armar(json(respuestaOk));
    expect(await verificador.verificar(null, '1.1.1.1', 'registro')).toBe(false);
    expect(await verificador.verificar('', '1.1.1.1', 'registro')).toBe(false);
    expect(await verificador.verificar('x'.repeat(2049), '1.1.1.1', 'registro')).toBe(false);
    expect(pedir).not.toHaveBeenCalled();
  });

  it('falla cerrado si Cloudflare no responde o responde con error, y lo avisa sin el secreto', async () => {
    const caido = armar(() => Promise.reject(new DOMException('tiempo', 'TimeoutError')));
    expect(await caido.verificador.verificar('t', '', 'sesion')).toBe(false);
    const error = armar(json({}, 500));
    expect(await error.verificador.verificar('t', '', 'sesion')).toBe(false);
    const avisos = [...caido.avisos.warn.mock.calls, ...error.avisos.warn.mock.calls].flat();
    expect(avisos).toHaveLength(2);
    expect(avisos.join(' ')).not.toContain(SECRETO);
  });

  it('sin IP no envía remoteip', async () => {
    const { verificador, pedir } = armar(json({ ...respuestaOk, action: 'sesion' }));
    expect(await verificador.verificar('t', '', 'sesion')).toBe(true);
    expect((pedir.mock.calls[0]?.[1]?.body as URLSearchParams).has('remoteip')).toBe(false);
  });
});

describe('VerificadorSinTurnstile', () => {
  it('fuera de producción deja pasar; en producción no deja pasar a nadie', async () => {
    expect(await new VerificadorSinTurnstile(true).verificar()).toBe(true);
    expect(await new VerificadorSinTurnstile(false).verificar()).toBe(false);
  });
});
