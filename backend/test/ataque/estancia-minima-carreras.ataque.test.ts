import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { sinFuga as sinFugaVentas } from './apoyo-disponibilidad';
import {
  conMinimo,
  contratar,
  estadia,
  FUGA_ESTANCIA,
  negada,
  preparar,
  vender,
} from './apoyo-estancia';
import { eventosDe, registroDesde } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { choque, despedir, piezas, sinVender } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { cuerpoDe, precios, sinFuga, TARIFAS } from './apoyo-tarifas';
import { usarIpsDesde } from './cliente';

/** Estancia mínima (#79): reintentos con el mismo id y carreras entre cambiarla y vender. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let admin: Llamar;
let tipoId: string;

usarIpsDesde(10);
beforeAll(contratar);
beforeEach(async () => {
  ({ admin, tipoId } = await preparar());
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('estancia mínima: reintentos y carreras', () => {
  it('lo ya vendido se devuelve igual; con otras fechas o con otro id no se cuela', async () => {
    const vendida = estadia(10, 1);
    const primera = await vender(vendida);
    sinFugaVentas(primera, 201, 'antes del mínimo');
    const mia = await conMinimo(3);
    const otraVez = await vender(vendida);
    sinFugaVentas(otraVez, 201, 'reintento');
    expect(cuerpoDe(otraVez)).toEqual(cuerpoDe(primera));
    const { reservaId } = vendida;
    await sinVender(async () => {
      for (const [desde, noches] of [
        [11, 1],
        [10, 2],
        [10, 3],
      ] as const) {
        choque(await vender(estadia(desde, noches, { reservaId })), 'reserva.id_en_uso');
      }
      negada(await vender({ ...vendida, reservaId: randomUUID() }), 'id nuevo');
    });
    // Un rechazo no gasta el id: al quitar el mínimo, el mismo pedido se vende una sola vez.
    const espera = estadia(10, 2);
    negada(await vender(espera), 'antes de quitarlo');
    const quitar = { estanciaMinima: null, precios: precios(tipoId, '120000') };
    sinFuga(await admin('PATCH', mia, quitar), 200, 'quitar');
    const rs = await Promise.all(Array.from({ length: 5 }, () => vender(espera)));
    for (const r of rs) sinFugaVentas(r, 201, 'después de quitarlo');
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
  });

  it('ponerlo mientras se vende: se vende entera o 409, y con el mínimo puesto ya no se vende', async () => {
    const mia = await conMinimo(null);
    let total = 0;
    for (let i = 0; i < 12; i += 1) {
      const poner = esperar(i * 2).then(() => admin('PATCH', mia, { estanciaMinima: 3 }));
      const [puesto, ...rs] = await Promise.all([
        poner,
        vender(estadia(10, 2)),
        vender(estadia(12, 1)),
      ]);
      sinFuga(puesto, 200, 'poner');
      for (const r of rs) if (r.estado !== 201) negada(r, `vuelta ${i}`);
      negada(await vender(estadia(10, 2)), 'ya puesto');
      const vendidas = rs.filter((r) => r.estado === 201).length;
      const enBase = await piezas(hotelA.empresaId);
      expect(enBase).toHaveLength((total += vendidas));
      for (const p of enBase) expect([p.noches > 0, p.estadias, p.eventos]).toEqual([true, 1, 1]);
      sinFuga(await admin('PATCH', mia, { estanciaMinima: null }), 200, 'quitar');
    }
  });

  it('quitar a la vez el mínimo y el precio: nunca queda vacía, y cada cambio deja su evento', async () => {
    for (let i = 0; i < 8; i += 1) {
      const mia = await conMinimo(null, [20 + i, 20 + i]);
      sinFuga(await admin('PATCH', mia, { estanciaMinima: 2 }), 200, 'poner');
      const rs = await Promise.all([
        admin('PATCH', mia, { estanciaMinima: null }),
        admin('PATCH', mia, { precios: precios(tipoId, null) }),
      ]);
      expect(rs.map((r) => r.estado).sort()).toEqual([200, 400]);
      expect(codigo(rs.find((r) => r.estado === 400)!)).toBe('temporada.vacia');
      expect(await eventosDe(hotelA.empresaId, mia.split('/').at(-1)!)).toHaveLength(3);
    }
    expect((await admin('GET', TARIFAS)).json?.temporadas).toHaveLength(8);
  });
});

it('ni errores del servidor ni nombres internos en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  expect(registroDesde(marca)).not.toMatch(FUGA_ESTANCIA);
});
