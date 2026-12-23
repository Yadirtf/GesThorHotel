import { randomUUID } from 'node:crypto';
import { sumarDias, type Fecha } from '@gesthor/dominio';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buscar, dia, resultadoSql, sinFuga as sinFugaVentas } from './apoyo-disponibilidad';
import {
  conMinimo,
  contratar,
  estadia,
  FUGA_ESTANCIA,
  negada,
  preparar,
  recepcion,
  vender,
} from './apoyo-estancia';
import { registroDesde } from './apoyo-habitaciones';
import { type Llamar } from './apoyo-invitaciones';
import { despedir, sinVender } from './apoyo-reservas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { cuerpoDe, fotoTarifas, libre, rechazados, sinFuga, TEMPORADAS } from './apoyo-tarifas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Estancia mínima por temporada (#79): quién la pone, con qué valores y si se puede vender saltándosela. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let admin: Llamar;
let tipoId: string;

usarIpsDesde(195);
beforeAll(contratar);
beforeEach(async () => {
  ({ admin, tipoId } = await preparar());
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('estancia mínima: quién la pone', () => {
  it('recepción, otra sede, otra empresa y sin sesión: no la ponen, no la quitan y nada cambia', async () => {
    const mia = await conMinimo(3);
    const enPlaya = await conMinimo(4, [10, 14], await como('dueno', 'hotelA', hotelA.sedeSinRol));
    const deB = await conMinimo(5, [10, 14], await como('dueno', 'hotelB'));
    const fotos = () => Promise.all([hotelA, hotelB].map((h) => fotoTarifas(h.empresaId)));
    const antes = await fotos();
    const nadie = await admin('PATCH', `${TEMPORADAS}/${randomUUID()}`, { estanciaMinima: 2 });
    for (const estanciaMinima of [null, 2, 30]) {
      const cuerpo = { estanciaMinima };
      sinFuga(await recepcion()('PATCH', mia, cuerpo), 403, 'recepción cambia');
      const nueva = libre(tipoId, cuerpo);
      sinFuga(await recepcion()('POST', TEMPORADAS, nueva), 403, 'recepción crea');
      for (const ruta of [enPlaya, deB]) {
        const r = await admin('PATCH', ruta, cuerpo);
        sinFuga(r, 404, 'temporada ajena');
        expect(cuerpoDe(r)).toEqual(cuerpoDe(nadie));
      }
      sinFuga(await pedir('PATCH', mia, { cuerpo, desde: ipNueva() }), 401, 'sin sesión');
    }
    expect(await fotos()).toEqual(antes);
  });

  it('la de otra sede o empresa no estorba, y en la base solo la app toca la suya, de 2 a 30', async () => {
    await conMinimo(30, [10, 14], await como('dueno', 'hotelA', hotelA.sedeSinRol));
    await conMinimo(30, [10, 14], await como('dueno', 'hotelB'));
    sinFugaVentas(await vender(estadia(10, 1)), 201, 'sin mínimo en esta sede');
    await conMinimo(3);
    const contexto = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
    const poner = (n: number) => `UPDATE temporadas SET estancia_minima = ${n}`;
    expect(await resultadoSql(contexto, poner(2))).toBe(1);
    for (const n of [0, 1, 31, -1]) expect(await resultadoSql(contexto, poner(n))).toBe('23514');
    for (const rol of ['gesthor_sesion', 'gesthor_worker']) {
      expect(await resultadoSql(contexto, poner(2), [], rol)).toBe('42501');
    }
  });
});

describe('estancia mínima: valores hostiles', () => {
  it('fuera de 2 a 30, con decimales o de otro tipo: 400 al crear y al cambiar', async () => {
    const mia = await conMinimo(3);
    const malos = [0, 1, 31, 1e9, 1e308, -1, 2.5, 2.0000001, '3', '', [], [3], {}, true];
    await rechazados(
      malos.flatMap((estanciaMinima) => [
        ['POST', TEMPORADAS, libre(tipoId, { estanciaMinima })],
        ['PATCH', mia, { estanciaMinima }],
      ]),
    );
    // NaN e infinito no existen en JSON: van crudos.
    const cabeceras = {
      Authorization: `Bearer ${await tokenDe('administrador')}`,
      'X-Gesthor-Sede': hotelA.sedeId,
    };
    for (const n of ['NaN', 'Infinity', '1e400', '-1e400', '03', '3n', '0x3', '9'.repeat(400)]) {
      const crudo = `{"estanciaMinima":${n}}`;
      const r = await pedir('PATCH', mia, { crudo, cabeceras, desde: ipNueva() });
      sinFuga(r, 400, n.slice(0, 20));
      expect(r.texto).not.toMatch(FUGA_ESTANCIA);
    }
  });

  it('campos de más, o quedar sin precios ni mínimo: 400; sin decirla se conserva', async () => {
    const mia = await conMinimo(3);
    const extras = ['estancia_minima', 'minimo', 'empresaId', 'sedeId', 'estanciaMaxima'];
    await rechazados([
      ...extras.flatMap((campo): [string, string, unknown][] => [
        ['PATCH', mia, { estanciaMinima: 5, [campo]: 2 }],
        ['POST', TEMPORADAS, libre(tipoId, { estanciaMinima: 5, [campo]: 2 })],
      ]),
      ['PATCH', mia, { estanciaMinima: null }],
      ['POST', TEMPORADAS, libre(tipoId, { precios: [] })],
      ['POST', TEMPORADAS, libre(tipoId, { precios: [], estanciaMinima: null })],
    ]);
    const r = await admin('PATCH', mia, { hasta: dia(13) });
    expect([r.estado, r.json?.estanciaMinima]).toEqual([200, 3]);
  });
});

describe('estancia mínima: vender saltándosela', () => {
  it('bordes: manda la noche de entrada, y lo que se cotiza es lo que se vende', async () => {
    await conMinimo(3);
    const casos = (cumple: boolean, lista: [number, number][]) =>
      lista.map(([desde, noches]) => ({ desde, noches, cumple }));
    const cumplen = casos(true, [
      [9, 1],
      [9, 2],
      [10, 3],
      [14, 3],
      [15, 1],
    ]);
    const cortas = casos(false, [
      [10, 1],
      [10, 2],
      [12, 2],
      [14, 1],
      [14, 2],
    ]);
    for (const { desde, noches, cumple } of [...cumplen, ...cortas]) {
      const muestra = `${noches} noches desde ${desde}`;
      const vista = await recepcion()('GET', buscar(dia(desde), dia(desde + noches)));
      sinFugaVentas(vista, 200, muestra);
      expect(vista.json?.estanciaMinima, muestra).toBe(cumple ? null : 3);
      expect(vista.texto).not.toMatch(FUGA_ESTANCIA);
      for (const { entrada, salida } of vista.json!.otrasFechas as {
        entrada: Fecha;
        salida: Fecha;
      }[]) {
        const dentro = entrada >= dia(10) && entrada <= dia(14);
        expect(dentro && salida < sumarDias(entrada, 3), `${muestra}: ofrece ${entrada}`).toBe(
          false,
        );
      }
      const r = await vender(estadia(desde, noches));
      if (cumple) sinFugaVentas(r, 201, muestra);
      else negada(r, muestra);
    }
  });

  it('reserva directa con trampas: ni campos de más ni totales la saltan', async () => {
    await conMinimo(3);
    await sinVender(async () => {
      negada(await vender(estadia(10, 2)), 'total correcto');
      negada(await vender(estadia(10, 2, { totalVisto: '360000.00' })), 'total de tres noches');
      for (const extra of [
        { estanciaMinima: null },
        { estanciaMinima: 2 },
        { hoy: dia(10) },
        { forzar: true },
      ]) {
        sinFugaVentas(await vender(estadia(10, 2, extra)), 400, JSON.stringify(extra));
      }
      sinFugaVentas(await vender(estadia(-2, 1)), 400, 'anteayer');
      const consulta = `${buscar(dia(10), dia(11))}&estanciaMinima=1`;
      const r = await recepcion()('GET', consulta);
      expect(r.estado === 400 || r.json?.estanciaMinima === 3, r.texto).toBe(true);
    });
  });

  it('con entrada de ayer u hoy no se exige; desde mañana sí', async () => {
    await conMinimo(30, [-3, 5]);
    for (const desde of [-1, 0]) sinFugaVentas(await vender(estadia(desde, 1)), 201, `${desde}`);
    for (const noches of [1, 29]) negada(await vender(estadia(1, noches)), 'mañana');
  });
});

it('ni errores del servidor ni nombres internos en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  expect(registroDesde(marca)).not.toMatch(FUGA_ESTANCIA);
});
