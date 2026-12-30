import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  AYER,
  cerrados,
  cerradoHasta,
  cerrar,
  CIERRE,
  eventosDeCierre,
  FUGA_CIERRE,
  limpiarCierres,
  marca,
  marcada,
  niega,
  noche,
  pedido,
  quedo,
  reservada,
  sinCerrar,
  sinCierres,
  sinFuga,
  ver,
} from './apoyo-cierre';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { limpiasEnVenta } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Fechas, tipos, tamaños e ids raros al cerrar el día (#109). */
const { hotelA } = inject('entorno');
const registro = registroDesde().length;
let personal: Empleado[];
let id = '';
let turno = 0;

usarIpsDesde(53504);
beforeAll(async () => {
  await limpiarCierres();
  personal = await recepcionistas(16);
  id = await reservada(hotelA.empresaId, (await limpiasEnVenta(await como('dueno'), 1)).ids[0]!);
});
afterAll(async () => {
  await despedir();
  await limpiarCierres();
});
beforeEach(async () => {
  await sinCierres();
});
const quien = () => personal[(turno += 1) % personal.length]!;
const alguien = (): Llamar => quien().llamar;
const crudo = (texto: string, tipo = 'application/json') =>
  pedir('POST', CIERRE, {
    ...{ crudo: texto, desde: ipNueva() },
    cabeceras: {
      ...{ Authorization: `Bearer ${quien().token}`, 'X-Gesthor-Sede': hotelA.sedeId },
      'Content-Type': tipo,
    },
  });
const dias = (desde: unknown, hasta: unknown = desde) => pedido([], { desde, hasta });

describe('qué días', () => {
  it('el de hoy, uno futuro o uno que ya pasó sin ser el primero: no cierra ninguno', () =>
    sinCerrar(async () => {
      for (const [desde, hasta] of [
        [AYER, noche(0)],
        [AYER, noche(1)],
        [AYER, '2099-12-31'],
        [noche(0), noche(0)],
        ['9999-12-31', '9999-12-31'],
      ])
        niega(await cerrar(alguien(), dias(desde, hasta)), 'cierre.nada_por_cerrar', hasta);
      for (const [desde, hasta] of [
        [noche(-2), AYER],
        [noche(-2), noche(-2)],
        ['0001-01-01', AYER],
      ])
        niega(await cerrar(alguien(), dias(desde, hasta)), 'cierre.cambio', `${desde} ${hasta}`);
      for (const [desde, hasta] of [
        ['9999-12-31', AYER],
        [AYER, '2020-01-01'],
      ])
        sinFuga(await cerrar(alguien(), dias(desde, hasta)), 400, 'al revés');
    }));

  it('con atraso: ni saltos, ni solapes, ni al revés, ni 367 días; 366 sí y seguidos', async () => {
    await cerradoHasta(hotelA, noche(-401));
    expect((await ver(alguien())).json?.porCerrar).toEqual({
      ...{ desde: noche(-400), hasta: noche(-35) },
    });
    await sinCerrar(async () => {
      for (const [desde, hasta] of [
        [-399, -35],
        [-401, -35],
        [-1, -1],
      ])
        niega(await cerrar(alguien(), dias(noche(desde!), noche(hasta!))), 'cierre.cambio');
      // Ya terminaron, pero son más de un año; y las que no han terminado.
      for (const hasta of [-34, -1])
        niega(await cerrar(alguien(), dias(noche(-400), noche(hasta))), 'cierre.cambio');
      for (const hasta of [0, 30])
        niega(await cerrar(alguien(), dias(noche(-400), noche(hasta))), 'cierre.nada_por_cerrar');
    });
    sinFuga(await cerrar(alguien(), dias(noche(-400), noche(-35))), 200, '366');
    const quedaron = await cerrados(hotelA.sedeId);
    expect(quedaron).toEqual(Array.from({ length: 367 }, (_, i) => noche(-401 + i)));
  });

  it('al día, hoy sigue sin poderse y repetir no escribe ni avisa otra vez', async () => {
    sinFuga(await cerrar(alguien()), 200, 'ayer');
    const avisos = (await eventosDeCierre(hotelA.sedeId)).length;
    await sinCerrar(async () => {
      niega(await cerrar(alguien(), dias(noche(0))), 'cierre.nada_por_cerrar');
      sinFuga(await cerrar(alguien()), 200, 'repetido');
    });
    expect(await eventosDeCierre(hotelA.sedeId)).toHaveLength(avisos);
  });
});

describe('cuerpos raros', () => {
  it('campos de más, de menos o de otro tipo: 400 y nada cambia', () =>
    sinCerrar(async () => {
      const { noLlegaron, ...sinMarcas } = pedido();
      const conMarca = (cambios: object) => pedido([{ ...marca(id), ...cambios }]);
      for (const mal of [
        ...[null, [], 'x', 1, {}, [pedido()], sinMarcas, { noLlegaron }],
        ...[null, 1, '', 'ayer', '2026-02-30', `${AYER}T00:00:00Z`, ` ${AYER}`, `${AYER}'--`]
          .concat(['infinity', '-infinity', '+012026-01-01', '٢٠٢٦-٠١-٠١'])
          .flatMap((x) => [pedido([], { desde: x }), pedido([], { hasta: x })]),
        ...[null, {}, 'x', id, [id], [null], [[marca(id)]], { 0: marca(id), length: 1 }].map((x) =>
          pedido([], { noLlegaron: x }),
        ),
        ...[null, 1, '', 'x', `${id}'--`, `{${id}}`, [id], { $ne: null }, `${id}\u0000`].map((x) =>
          conMarca({ reservaId: x }),
        ),
        ...[{ empresaId: hotelA.empresaId }, { sedeId: hotelA.sedeId }, { habitaciones: 9 }]
          .concat([{ ocurridoEn: 0 }, { usuarioId: id }] as never[])
          .map((x) => pedido([], x)),
        ...[{ motivo: 'hotel' }, { penalidad: '0.00' }].map(conMarca),
      ])
        sinFuga(await cerrar(alguien(), mal), 400, JSON.stringify(mal)?.slice(0, 120));
    }));

  it('el cobro como número, negativo, con más o menos decimales, enorme o en otro alfabeto: 400', () =>
    sinCerrar(async () => {
      const cobros = [0, null, '', '0', '0.0', '0.000', '-0.00', '+0.00', ' 0.00', '0,00', '1e2'];
      for (const cobro of [...cobros, 'NaN', '٠.٠٠', '99999999999999999.00', '0.00\n', [], {}])
        sinFuga(
          await cerrar(alguien(), pedido([{ reservaId: id, penalidadVista: cobro }])),
          ...([400, JSON.stringify(cobro)] as const),
        );
      // Bien escritos, pero no es lo que se cobra: tampoco lo que vale igual escrito distinto.
      for (const cobro of ['0.01', '00.00', '9999999999999999.99'])
        niega(await cerrar(alguien(), pedido([marca(id, cobro)])), 'cierre.cambio', cobro);
    }));

  it('JSON roto, enorme, de otro tipo o con __proto__: 4xx limpio', () =>
    sinCerrar(async () => {
      const bueno = JSON.stringify(pedido());
      for (const [texto, tipo] of [
        ['{', undefined],
        [bueno.slice(0, -1), undefined],
        [bueno.replace('{', '{"__proto__":{"a":1},'), undefined],
        [bueno.replace('{', '{"constructor":{"prototype":{}},'), undefined],
        [JSON.stringify(pedido([], { x: 'a'.repeat(2_000_000) })), undefined],
        [`${'['.repeat(20_000)}${']'.repeat(20_000)}`, undefined],
        [bueno, 'text/plain'],
        ['desde=1&hasta=1', 'application/x-www-form-urlencoded'],
      ] as const) {
        const r = await crudo(texto, tipo);
        expect([400, 413, 415], texto.slice(0, 60)).toContain(r.estado);
        sinFuga(r, r.estado, texto.slice(0, 60));
      }
    }));

  it('la misma dos veces, cambiando mayúsculas: 400; 101 marcas: 400', () =>
    sinCerrar(async () => {
      for (const otra of [id, id.toUpperCase()])
        sinFuga(await cerrar(alguien(), pedido([marca(id), marca(otra)])), 400, 'repetida');
      const muchas = Array.from({ length: 101 }, () => marca(randomUUID()));
      sinFuga(await cerrar(alguien(), pedido(muchas)), 400, '101');
      niega(await cerrar(alguien(), pedido(muchas.slice(1))), 'cierre.cambio', '100 inventadas');
    }));

  it('con el id en mayúsculas la marca una vez, y repetirlo en minúsculas es lo mismo', async () => {
    sinFuga(await cerrar(alguien(), pedido([marca(id.toUpperCase())])), 200, 'mayúsculas');
    expect(await quedo(id)).toEqual(marcada());
    await sinCerrar(async () => {
      sinFuga(await cerrar(alguien(), pedido([marca(id)])), 200, 'minúsculas');
    });
  });
});

it('nada de eso dejó errores del servidor ni nombres de la base en el registro', () => {
  const nuevo = registroDesde(registro);
  expect(nuevo).not.toMatch(/"level":(50|60)/);
  expect(nuevo).not.toMatch(FUGA);
  expect(nuevo).not.toMatch(new RegExp(FUGA_CIERRE.source.split('|').slice(0, 3).join('|')));
});
