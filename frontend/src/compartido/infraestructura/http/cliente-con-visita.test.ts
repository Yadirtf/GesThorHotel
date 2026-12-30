import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { crearAlmacenVisita } from './almacen-visita';
import { crearClienteConVisita, crearSedeConVisita } from './cliente-con-visita';
import { crearClienteHttp } from './cliente-http';
import { crearAlmacenSedeActiva } from './sede-activa';

const json = (estado: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status: estado });

function armar(responder: () => Promise<Response> = () => Promise.resolve(json(200, {}))) {
  const visita = crearAlmacenVisita();
  const pedidos: string[] = [];
  const fetch = vi.fn((url: string, { method, headers }: RequestInit) => {
    const { Authorization = '' } = headers as Record<string, string>;
    pedidos.push(`${method ?? ''} ${url} ${Authorization}`);
    return responder();
  }) as unknown as typeof globalThis.fetch;
  const de = (tokenAcceso: () => string | null) =>
    crearClienteHttp({ urlBase: '', fetch, tokenAcceso });
  const cliente = crearClienteConVisita({
    propio: de(() => 'mio'),
    delHotel: de(() => visita.leer()),
    visita,
  });
  const sucesos: string[] = [];
  visita.escuchar((s) => sucesos.push(s));
  const leer = () => cliente.obtener('/api/v1/mi-acceso', z.any() as never);
  return { visita, pedidos, cliente, sucesos, leer };
}

describe('cliente durante una visita de soporte (#118)', () => {
  it('sin visita todo va con la sesión', async () => {
    const { pedidos, cliente, leer, sucesos } = armar();
    await leer();
    await cliente.enviar('/api/v1/reservas', {} as never, z.any() as never);
    expect(pedidos).toEqual([
      'GET /api/v1/mi-acceso Bearer mio',
      'POST /api/v1/reservas Bearer mio',
    ]);
    expect(sucesos).toEqual([]);
  });

  it('lee con el acceso de soporte; la sesión y la salida siguen con la propia', async () => {
    const { visita, pedidos, cliente, leer } = armar();
    visita.abrir('soporte');
    await leer();
    await cliente.enviar('/api/v1/sesion/renovar', undefined, z.any() as never, {
      conCookie: true,
    });
    await cliente.enviar(
      '/api/v1/consola/soporte/cierre',
      { accesoId: null },
      z.undefined() as never,
    );
    expect(pedidos).toEqual([
      'GET /api/v1/mi-acceso Bearer soporte',
      'POST /api/v1/sesion/renovar Bearer mio',
      'POST /api/v1/consola/soporte/cierre Bearer mio',
    ]);
  });

  it('nada que escriba sale a la red, y se avisa', async () => {
    const { visita, pedidos, cliente, sucesos } = armar();
    visita.abrir('soporte');
    const [ruta, cuerpo, esquema] = ['/api/v1/x', {}, z.any()] as unknown as [never, never, never];
    const respuestas = await Promise.all([
      cliente.enviar(ruta, cuerpo, esquema),
      cliente.reemplazar(ruta, cuerpo, esquema),
      cliente.actualizar(ruta, cuerpo, esquema),
      cliente.eliminar(ruta),
      // Se parece a una ruta de la sesión, pero no lo es.
      cliente.enviar('/api/v1/sesiones-ajenas' as never, cuerpo, esquema),
    ]);
    for (const r of respuestas) {
      expect(r).toMatchObject({
        ok: false,
        error: { estado: 403, cuerpo: { codigo: 'soporte.no_permitido' } },
      });
    }
    expect(pedidos).toEqual([]);
    expect(sucesos).toEqual(Array(5).fill('no-permitido'));
  });

  it('un 401 dice que terminó, pero no el que llega tarde de una visita anterior', async () => {
    let soltar: (r: Response) => void = () => undefined;
    const { visita, leer, sucesos } = armar(
      () =>
        new Promise((resolver) => {
          soltar = resolver;
        }),
    );
    visita.abrir('una');
    const tarde = leer();
    visita.abrir('otra');
    soltar(json(401, {}));
    await tarde;
    expect(sucesos).toEqual([]);
    const deAhora = leer();
    soltar(json(401, {}));
    await deAhora;
    expect(sucesos).toEqual(['terminada']);
  });

  it('se puede dejar de escuchar', () => {
    const visita = crearAlmacenVisita();
    const oyente = vi.fn();
    visita.escuchar(oyente)();
    visita.avisar('terminada');
    expect(oyente).not.toHaveBeenCalled();
  });
});

describe('sede durante una visita de soporte (#118)', () => {
  it('no se guarda en el equipo ni se mezcla con la propia', () => {
    const guardado = new Map<string, string>();
    const almacen = {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => guardado.set(k, v),
      removeItem: (k: string) => guardado.delete(k),
    } as unknown as Storage;
    const visita = crearAlmacenVisita();
    const sede = crearSedeConVisita(crearAlmacenSedeActiva(almacen), visita);
    sede.fijar('ana', 'propia');
    visita.abrir('una');
    expect(sede.leer()).toBeNull();
    sede.fijar('soporte', 'ajena');
    expect([sede.leer(), sede.activaDe('soporte'), sede.guardada('soporte')]).toEqual([
      'ajena',
      'ajena',
      null,
    ]);
    visita.abrir('otra');
    expect(sede.leer()).toBeNull();
    visita.soltar();
    expect(sede.leer()).toBe('propia');
    expect([...guardado.values()]).toEqual(['propia']);
  });

  it('una respuesta que llega tarde se anota donde se pidió, al entrar y al salir', () => {
    const visita = crearAlmacenVisita();
    const sede = crearSedeConVisita(crearAlmacenSedeActiva(null), visita);
    const antes = sede.deAhora();
    visita.abrir('una');
    antes.fijar('ana', 'propia');
    expect(sede.leer()).toBeNull();
    const durante = sede.deAhora();
    visita.soltar();
    durante.fijar('soporte', 'ajena');
    expect(sede.leer()).toBe('propia');
  });
});
