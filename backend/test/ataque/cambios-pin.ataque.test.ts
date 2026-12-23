import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  cancelar,
  correr,
  cotizar,
  cuerpo,
  guardada,
  limpiar,
  mover,
  niega,
  sinCambios,
  sinFuga,
} from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado, type Marcado } from './apoyo-dispositivos';
import { estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { conToken, despedir, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { precios, TARIFAS } from './apoyo-tarifas';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Mover con PIN en un equipo compartido (#85) y los topes por cuenta. */
const { hotelA } = inject('entorno');
let caja: Marcado;
let [dueno, vendedora]: Llamar[] = [];
let t: TipoSembrado;

usarIpsDesde(1792);
beforeAll(async () => {
  await limpiarPines();
  await limpiar();
  dueno = await como('dueno');
  t = await enVenta(dueno, 2);
  caja = await marcado((await entrarCon(hotelA)).token);
  vendedora = (await recepcionistas(1))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiar();
});
async function persona() {
  const p = await personaConPin();
  const { token: tokenPin } = await abrirConPin(caja.cookie, p);
  return { tokenPin, token: p.sesion.token, conPin: conToken(tokenPin, hotelA.sedeId) };
}
const vender = async (desde: number, hasta: number, noches = hasta - desde) =>
  (
    await vendida(vendedora!, t.tipoId, {
      ...{ habitacionId: t.ids[0], entrada: dia(desde), salida: dia(hasta) },
      totalVisto: `${120_000 * noches}.00`,
    })
  ).p.reservaId;
const tarifa = async (precio: string) =>
  sinFuga(await dueno!('PATCH', TARIFAS, { precios: precios(t.tipoId, precio) }), 200, 'tarifa');
const pideClave = (r: Respuesta) => {
  sinFuga(r, 403, 'bajar');
  expect(r.json?.codigo).toBe('cuenta.requiere_contrasena');
};

describe('con PIN', () => {
  it('no se baja el total acortando, corriendo a noches baratas ni en dos pasos', async () => {
    const { conPin } = await persona();
    const id = await vender(10, 12);
    const a = (dias: [number, number], versionVista: number, totalVisto: string | null) =>
      mover(conPin, id, cuerpo(t.ids[0]!, dias, { versionVista, totalVisto }));
    await tarifa('50000');
    await sinCambios(async () => {
      pideClave(await a([10, 11], 1, '120000.00'));
      pideClave(await a([11, 13], 1, '170000.00'));
      pideClave(await a([20, 22], 1, '100000.00'));
      // Sin decir el total, o diciendo el de antes, tampoco pasa.
      for (const visto of [null, '240000.00', '0.00'])
        niega(await a([20, 22], 1, visto), 'reserva.precio_cambio');
    });
    // Primero alargar con noches baratas y luego quitar las caras: el segundo paso también baja.
    sinFuga(await a([10, 14], 1, '340000.00'), 200, 'alargar');
    pideClave(await a([12, 14], 2, '100000.00'));
    pideClave(await a([12, 18], 2, '300000.00'));
    pideClave(await a([10, 13], 2, '290000.00'));
    expect(await guardada(id)).toMatchObject({ total: '340000.00', version: 2, eventos: 1 });
    await tarifa('120000');
    sinFuga(await cancelar(vendedora!, id), 200, 'cancelar');
  });

  it('una que ya terminó no se ve ni se mueve, igual que una inventada', async () => {
    const { conPin } = await persona();
    const id = await vender(10, 12);
    await correr(id, -3, -1);
    await sinCambios(async () => {
      for (const dias of [
        [-3, -1],
        [-3, 5],
        [30, 32],
      ] as [number, number][]) {
        const r = await mover(conPin, id, cuerpo(t.ids[0]!, dias));
        sinFuga(r, 404, String(dias));
        expect(r.json?.codigo).toBe('reserva.no_encontrada');
        sinFuga(await cotizar(conPin, id, t.ids[0]!, dias), 404, 'cotizar');
      }
      niega(await mover(vendedora!, id, cuerpo(t.ids[0]!, [-3, 5])), 'reserva.ya_termino');
      niega(await mover(vendedora!, id, cuerpo(t.ids[0]!, [30, 32])), 'reserva.ya_termino');
    });
  });

  it('en otra sede: 403', async () => {
    const { tokenPin } = await persona();
    const id = await vender(50, 52);
    const alla = conToken(tokenPin, hotelA.sedeSinRol);
    await sinCambios(async () => {
      sinFuga(await mover(alla, id, cuerpo(t.ids[1]!, [50, 52])), 403, 'otra sede');
      sinFuga(await cotizar(alla, id, t.ids[1]!, [50, 52]), 403, 'otra sede');
    });
  });
});

describe('topes por cuenta', () => {
  const rafaga = (
    p: { token: string; tokenPin: string },
    n: number,
    una: (l: Llamar) => Promise<Respuesta>,
  ) => {
    const redes = Array.from({ length: Math.ceil(n / 5) }, (_, i) =>
      conToken(i % 2 ? p.token : p.tokenPin, hotelA.sedeId),
    );
    return Promise.all(Array.from({ length: n }, (_, i) => una(redes[Math.floor(i / 5)]!)));
  };
  it('30 cambios y 60 consultas por minuto, sumando PIN, contraseña y redes', async () => {
    const p = await persona();
    const id = await vender(60, 62);
    const movidas = await rafaga(p, 40, (l) => mover(l, id, {}));
    expect(estados(movidas)).toEqual({ 400: 30, 429: 10 });
    for (const r of movidas.filter((x) => x.estado === 429))
      expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
    const vistas = await rafaga(p, 70, (l) => cotizar(l, id, t.ids[1]!, [60, 62]));
    expect(estados(vistas)).toEqual({ 200: 60, 429: 10 });
    sinFuga(await mover(vendedora!, id, cuerpo(t.ids[1]!, [60, 62])), 200, 'otra cuenta');
  });
});
