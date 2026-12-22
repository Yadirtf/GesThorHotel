import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { consultar, FUGA, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  DEFECTO,
  distinta,
  fotoPoliticas,
  FUGA_POLITICAS,
  politica,
  POLITICAS,
  sinFuga,
} from './apoyo-politicas';
import { como, restaurarHoteles, SEDES, tokenDe } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Autorización y aislamiento de las políticas de la sede (#70). */
const { hotelA, hotelB, origen } = inject('entorno');
const { sedeId: centro, sedeSinRol: playa } = hotelA;
const marca = registroDesde().length;

usarIpsDesde(12);
beforeEach(restaurarHoteles);
afterAll(restaurarHoteles);

const CAMBIO = distinta(1);
const guardar = (llamar: Llamar, cuerpo: unknown = CAMBIO) => llamar('PUT', POLITICAS, cuerpo);
/** Leer y cambiar dan `estado` sin datos, y la base queda igual. */
async function cerrado(llamar: Llamar, estado: number, muestra: string): Promise<void> {
  const antes = await fotoPoliticas();
  for (const r of [await llamar('GET', POLITICAS), await guardar(llamar)]) {
    sinFuga(r, estado, muestra);
    expect(r.texto).not.toContain('horaEntrada');
  }
  expect(await fotoPoliticas()).toEqual(antes);
}
const conCabeceras =
  (cabeceras: Record<string, string>): Llamar =>
  (metodo, ruta, cuerpo) =>
    pedir(metodo, ruta, { cuerpo, cabeceras, desde: ipNueva() });

describe('políticas: sesión, rol y sede', () => {
  it('sin token, falsificado o sin firma: 401, también con las cabeceras de la app', async () => {
    const token = await tokenDe('dueno');
    const [cabeza, cuerpo, firma] = token.split('.');
    const nada = Buffer.from('{"alg":"none"}').toString('base64url');
    const otro = Buffer.from('{"sub":"x"}').toString('base64url');
    const falsos = [
      `${token.slice(0, -4)}AAAA`,
      `${nada}.${cuerpo}.`,
      `${cabeza}.${otro}.${firma}`,
    ];
    for (const falso of [null, '', ...falsos]) {
      const cabeceras: Record<string, string> = { ...deLaApp(), 'X-Gesthor-Sede': centro };
      if (falso !== null) cabeceras.Authorization = `Bearer ${falso}`;
      await cerrado(conCabeceras(cabeceras), 401, String(falso));
    }
  });

  it('con sesión pero sin sede, vacía o que no es un id: 4xx sin datos ni escritura', async () => {
    const antes = await fotoPoliticas();
    const Authorization = `Bearer ${await tokenDe('dueno')}`;
    for (const sede of [null, '', 'x', `${centro},${playa}`, `${centro}'--`, '*']) {
      const llamar = conCabeceras({
        Authorization,
        ...(sede === null ? {} : { 'X-Gesthor-Sede': sede }),
      });
      for (const r of [await llamar('GET', POLITICAS), await guardar(llamar)]) {
        // Sin elegir sede, 409 «sede.elegir»; con una que no es suya o no es un id, 400 o 403.
        const posibles = sede === null ? [409] : [400, 403];
        expect(posibles, `${sede} → ${r.estado} ${r.texto}`).toContain(r.estado);
        sinFuga(r, r.estado, String(sede));
        expect(r.texto).not.toContain('horaEntrada');
      }
    }
    expect(await fotoPoliticas()).toEqual(antes);
  });

  it('otra sede, sede de otro hotel o inventada: 403', async () => {
    for (const [i, llamar] of [
      await como('recepcion', 'hotelA', playa),
      await como('administrador', 'hotelA', playa),
      await como('administrador', 'hotelA', hotelB.sedeId),
      await como('dueno', 'hotelA', hotelB.sedeId),
      await como('dueno', 'hotelB', centro),
      await como('dueno', 'hotelA', '11111111-1111-4111-8111-111111111111'),
    ].entries()) {
      await cerrado(llamar, 403, `caso ${i}`);
    }
  });

  it('recepción lee y no cambia, ni con un cuerpo roto; los demás roles, nada', async () => {
    const llamar = await como('recepcion');
    const antes = await fotoPoliticas();
    expect((await llamar('GET', POLITICAS)).json).toEqual(DEFECTO);
    for (const cuerpo of [CAMBIO, DEFECTO, {}, politica({ rol: 'dueno' })]) {
      // El 403 llega antes que la validación: no cuenta nada del formato.
      sinFuga(await guardar(llamar, cuerpo), 403, JSON.stringify(cuerpo));
    }
    expect(await fotoPoliticas()).toEqual(antes);
    const rol = (nuevo: string) =>
      consultar('UPDATE roles_sede SET rol = $1 WHERE miembro_id = $2', [
        nuevo,
        hotelA.recepcion.miembroId,
      ]);
    try {
      for (const nuevo of ['ama-de-llaves', 'mantenimiento', 'contador']) {
        await rol(nuevo);
        await cerrado(llamar, 403, nuevo);
      }
    } finally {
      await rol('recepcion');
    }
  });

  it('una sede inactiva no se lee ni se cambia, ni siendo el dueño', async () => {
    const enPlaya = await como('dueno', 'hotelA', playa);
    const dueno = await como('dueno');
    expect((await dueno('POST', `${SEDES}/${playa}/desactivar`)).estado).toBe(204);
    await cerrado(enPlaya, 403, 'inactiva');
  });
});

describe('políticas: cada sede ve solo las suyas', () => {
  it('cambiar una no se nota en las demás, ni en la base ni en la respuesta', async () => {
    const r = await guardar(await como('administrador'));
    sinFuga(r, 200, 'guardar');
    // Igualdad exacta: ni empresa, ni sede, ni quién la cambió.
    expect(r.json).toEqual({ ...CAMBIO, version: 1 });
    const lectura = await (await como('recepcion'))('GET', POLITICAS);
    expect(lectura.json).toEqual(r.json);
    expect(lectura.cabeceras['cache-control']).toBe('no-store');
    for (const otra of [
      await como('dueno', 'hotelA', playa),
      await como('dueno', 'hotelB'),
      await como('dueno', 'hotelB', hotelB.sedeSinRol),
    ]) {
      expect((await otra('GET', POLITICAS)).json).toEqual(DEFECTO);
    }
    const { filas } = await fotoPoliticas();
    expect(filas).toMatchObject([{ empresa_id: hotelA.empresaId, sede_id: centro, numero: 1 }]);
  });

  it('apuntar a otra sede por la consulta no lee ni escribe en ella', async () => {
    const llamar = await como('administrador');
    const cola = `?sedeId=${playa}&sede_id=${playa}&empresaId=${hotelB.empresaId}&version=0`;
    expect([200, 400]).toContain((await llamar('GET', POLITICAS + cola)).estado);
    expect([200, 400]).toContain((await llamar('PUT', POLITICAS + cola, CAMBIO)).estado);
    const { filas } = await fotoPoliticas();
    expect(filas.filter((f) => f.sede_id !== centro)).toEqual([]);
  });

  it('no hay otro verbo ni ruta para editar, borrar o listar versiones: 404', async () => {
    const llamar = await como('dueno');
    await guardar(llamar);
    const antes = await fotoPoliticas();
    for (const metodo of ['POST', 'PATCH', 'DELETE']) {
      sinFuga(await llamar(metodo, POLITICAS, CAMBIO), 404, metodo);
    }
    for (const metodo of ['GET', 'PUT', 'PATCH', 'DELETE']) {
      for (const cola of ['/1', '/versiones', `/${playa}`]) {
        sinFuga(await llamar(metodo, POLITICAS + cola, CAMBIO), 404, metodo + cola);
      }
    }
    expect(await fotoPoliticas()).toEqual(antes);
  });

  it('CORS: la app puede usar PUT y otro origen no recibe permiso', async () => {
    const previa = (Origin: string) =>
      pedir('OPTIONS', POLITICAS, {
        cabeceras: { Origin, 'Access-Control-Request-Method': 'PUT' },
        desde: ipNueva(),
      });
    const buena = await previa(origen);
    expect(buena.cabeceras['access-control-allow-origin']).toBe(origen);
    expect(buena.cabeceras['access-control-allow-methods']).toMatch(/PUT/);
    const mala = await previa('https://malo.test');
    expect(mala.cabeceras['access-control-allow-origin']).toBeUndefined();
  });

  it('nada de lo anterior dejó un 500 ni algo interno en el registro', () => {
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(FUGA_POLITICAS);
    expect(registro).not.toMatch(/"level":(50|60)/);
  });
});
