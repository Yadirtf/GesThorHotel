import { describe, expect, it, vi } from 'vitest';

import { crearClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import { crearServicioSoporteHttp } from './servicio-soporte-http';

const PEDIDO = {
  hotelId: 'h',
  desde: null,
  motivo: 'La caja no cuadra',
  identidad: { contrasena: 'c', codigo: { tipo: 'app', codigo: '123456' } },
} as const;

function con(estado: number | 'red', cuerpo: object = {}) {
  const fetch = vi.fn<(url: string, opciones: { body: string }) => Promise<Response>>(() =>
    estado === 'red'
      ? Promise.reject(new Error('red'))
      : Promise.resolve(
          estado === 204
            ? new Response(null, { status: 204 })
            : new Response(JSON.stringify(cuerpo), { status: estado }),
        ),
  );
  const servicio = crearServicioSoporteHttp(
    crearClienteHttp({ urlBase: '', fetch: fetch as unknown as typeof globalThis.fetch }),
  );
  const enviado = () => JSON.parse(fetch.mock.calls[0]?.[1].body ?? 'null') as unknown;
  return { servicio, enviado };
}
const rechazo = (estado: number, codigo?: string, resto: object = {}) =>
  con(estado, { estado, mensaje: 'De la API', ...(codigo ? { codigo } : {}), ...resto });

describe('servicio de soporte (#118)', () => {
  it('entra con uno de los dos códigos', async () => {
    const visita = { accesoId: 'a', tokenAcceso: 't', venceEn: 'x', hotel: 'Sol' };
    const app = con(200, visita);
    await expect(app.servicio.entrar(PEDIDO)).resolves.toMatchObject({
      ok: true,
      valor: { accesoId: 'a', token: 't', hotel: 'Sol' },
    });
    const base = { hotelId: 'h', motivo: 'La caja no cuadra', contrasena: 'c' };
    expect(app.enviado()).toEqual({ ...base, codigo: '123456' });
    const otro = con(200, visita);
    const codigo = { tipo: 'recuperacion', codigo: 'ABCD' } as const;
    await otro.servicio.entrar({ ...PEDIDO, identidad: { contrasena: 'c', codigo } });
    expect(otro.enviado()).toEqual({ ...base, codigoRecuperacion: 'ABCD' });
  });

  it.each([
    [con('red'), { tipo: 'sin-conexion' }],
    [con(200, { otra: 'cosa' }), { tipo: 'inesperado' }],
    [rechazo(403, 'cuenta.reautenticacion_invalida'), { tipo: 'identidad' }],
    [rechazo(429, 'solicitud.limite_cuenta'), { tipo: 'tope' }],
    [rechazo(429, 'cuenta.bloqueada'), { tipo: 'bloqueada', mensaje: 'De la API' }],
    [rechazo(400, 'soporte.motivo_invalido'), { tipo: 'motivo' }],
    [rechazo(400, undefined, { campos: { motivo: 'Corto' } }), { tipo: 'motivo' }],
    [rechazo(404, 'consola.hotel_inexistente'), { tipo: 'inexistente' }],
    [rechazo(403, 'consola.solo_operador'), { tipo: 'sin-permiso' }],
    [rechazo(503, 'cuenta.no_configurada'), { tipo: 'no-disponible' }],
    [rechazo(500), { tipo: 'inesperado' }],
  ])('dice por qué no se pudo (%#)', async ({ servicio }, error) => {
    expect(await servicio.entrar(PEDIDO)).toEqual({ ok: false, error });
  });

  it('cerrar solo se repite si no se pudo hablar con la API', async () => {
    const ok = con(204);
    expect(await ok.servicio.cerrar('a')).toBe('cerrado');
    expect(ok.enviado()).toEqual({ accesoId: 'a' });
    expect(await con(500).servicio.cerrar('a')).toBe('sin-saber');
    expect(await con('red').servicio.cerrar('a')).toBe('sin-red');
  });
});
