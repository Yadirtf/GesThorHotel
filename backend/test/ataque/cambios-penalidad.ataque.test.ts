import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cancelar,
  condiciones,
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
import type { Llamar } from './apoyo-invitaciones';
import { conPlan } from './apoyo-planes';
import {
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { precios, TARIFAS, temporada, TEMPORADAS } from './apoyo-tarifas';
import { usarIpsDesde } from './cliente';

/** Mover para no pagar (#85): la penalidad, el precio visto, la versión y la estancia mínima. */
let dueno: Llamar;
let personal: Empleado[];
let t: TipoSembrado;
let turno = 0;
let libre = 100;

usarIpsDesde(2048);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  personal = await recepcionistas(8);
  t = await enVenta(dueno, 20);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
let siguiente = 0;
const otra = () => t.ids[(siguiente += 1) % t.ids.length]!;
const vender = async (h: string, desde: number, hasta: number, cambios = {}) =>
  (
    await vendida(alguien(), t.tipoId, {
      ...{ habitacionId: h, entrada: dia(desde), salida: dia(hasta) },
      ...{ totalVisto: `${120_000 * (hasta - desde)}.00`, ...cambios },
    })
  ).p.reservaId;
const costo = async (id: string) => {
  const r = await alguien()('GET', `${RESERVAS}/${id}/cancelacion`);
  sinFuga(r, 200, 'costo');
  return (r.json!.opciones as { motivo: string; penalidad: string }[]).find(
    (o) => o.motivo === 'huesped',
  )?.penalidad;
};
const a = (
  id: string,
  h: string,
  dias: number[],
  versionVista = 1,
  totalVisto: string | null = null,
) => mover(alguien(), id, cuerpo(h, dias as [number, number], { versionVista, totalVisto }));

describe('cuando cancelar ya cuesta', () => {
  it('no se acorta ni se corren las fechas, con cualquier total o destino', async () => {
    await condiciones(dueno, { diasCancelacionGratis: 7 });
    const [h, g] = [otra(), otra()];
    const id = await vender(h, 2, 5);
    expect(await costo(id)).toBe('72000.00');
    await sinCambios(async () => {
      for (const dias of [
        [2, 4],
        [3, 5],
        [3, 6],
        [1, 4],
        [4, 7],
        [5, 8],
        [60, 63],
      ])
        for (const destino of [h, g]) {
          niega(await a(id, destino, dias, 1, '360000.00'), 'reserva.quitar_noches_cuesta');
          niega(await cotizar(alguien(), id, destino, dias), 'reserva.quitar_noches_cuesta');
        }
    });
  });

  it('alargar por las dos puntas no gana plazo ni deja quitar después las de antes', async () => {
    const h = otra();
    const id = await vender(h, 2, 4);
    sinFuga(await a(id, h, [2, 20], 1, '2160000.00'), 200, 'alargar al final');
    expect(await costo(id)).toBe('432000.00');
    niega(await a(id, h, [15, 20], 2, '600000.00'), 'reserva.quitar_noches_cuesta');
    sinFuga(await a(id, h, [1, 20], 2, '2280000.00'), 200, 'alargar al principio');
    niega(await a(id, h, [2, 20], 3, '2160000.00'), 'reserva.quitar_noches_cuesta');
    niega(await cancelar(alguien(), id), 'reserva.penalidad_cambio');
    expect(await costo(id)).toBe('456000.00');
  });

  it('una no reembolsable próxima no se vuelve reembolsable al moverla', async () => {
    await condiciones(dueno, { diasCancelacionGratis: null });
    const p = await conPlan(dueno, { suplemento: null, descuento: 10, noReembolsable: true });
    const h = otra();
    const id = await vender(h, 2, 4, { planId: p.planId, totalVisto: '216000.00' });
    expect(await costo(id)).toBe('43200.00');
    for (const dias of [
      [30, 32],
      [3, 5],
      [2, 3],
    ])
      niega(await a(id, h, dias, 1, '216000.00'), 'reserva.quitar_noches_cuesta');
    sinFuga(await a(id, otra(), [2, 4]), 200, 'solo de habitación');
    sinFuga(await a(id, h, [2, 5], 2, '324000.00'), 200, 'alargar con su plan');
    expect(await costo(id)).toBe('64800.00');
  });
});

it('ya empezada: solo se alarga en la misma habitación y sigue sin poder cancelarla el huésped', async () => {
  const [h, g] = [otra(), otra()];
  const id = await vender(h, 10, 13);
  await correr(id, -1, 2);
  await sinCambios(async () => {
    for (const [destino, dias] of [
      [g, [-1, 2]],
      [h, [-1, 1]],
      [h, [0, 2]],
      [h, [0, 3]],
      [h, [-2, 2]],
      [g, [-1, 5]],
      [h, [30, 33]],
    ] as const)
      niega(await a(id, destino, [...dias]), 'reserva.no_se_puede_mover', String(dias));
  });
  sinFuga(await a(id, h, [-1, 3], 1, '480000.00'), 200, 'alargar');
  expect(await costo(id)).toBeUndefined();
});

describe('lo que se vio', () => {
  it('otro total, null si cambia, o una versión vieja o futura: 409 y nada cambia', async () => {
    const h = otra();
    libre += 5;
    const id = await vender(h, libre, libre + 2);
    sinFuga(await dueno('PATCH', TARIFAS, { precios: precios(t.tipoId, '200000') }), 200, 'tarifa');
    const mas = [libre, libre + 3];
    await sinCambios(async () => {
      for (const visto of [null, '240000.00', '360000.00', '439999.99', '440000.01', '0.00'])
        niega(await a(id, h, mas, 1, visto), 'reserva.precio_cambio', String(visto));
      for (const version of [2, 2_147_483_647])
        niega(await a(id, h, mas, version, '440000.00'), 'reserva.cambio_entretanto');
    });
    const r = await a(id, h, mas, 1, '440000.00');
    sinFuga(r, 200, 'el debido');
    expect(r.json?.total).toBe('440000.00');
    niega(await a(id, h, [libre, libre + 4], 1, '640000.00'), 'reserva.cambio_entretanto');
    // Quitar y volver a poner una noche la cobra a lo de hoy, no a lo que valía.
    sinFuga(await a(id, h, [libre + 1, libre + 3], 2, '320000.00'), 200, 'quitar');
    niega(await a(id, h, mas, 3, '440000.00'), 'reserva.precio_cambio');
    sinFuga(await a(id, h, mas, 3, '520000.00'), 200, 'volver a ponerla');
    expect(await guardada(id)).toMatchObject({ total: '520000.00', version: 4, eventos: 3 });
    sinFuga(await dueno('PATCH', TARIFAS, { precios: precios(t.tipoId, '120000') }), 200, 'tarifa');
  });

  it('la estancia mínima no se burla corriendo una reserva hacia el puente', async () => {
    const cinco = { nombre: 'Puente', desde: dia(300), hasta: dia(310), precios: [] };
    const creada = await dueno('POST', TEMPORADAS, {
      ...temporada(t.tipoId, cinco),
      estanciaMinima: 5,
    });
    sinFuga(creada, 201, 'temporada');
    const h = otra();
    const id = await vender(h, 298, 302);
    for (const dias of [
      [300, 302],
      [300, 304],
      [301, 304],
    ])
      niega(
        await a(id, h, dias, 1, `${120_000 * (dias[1]! - dias[0]!)}.00`),
        'reserva.estancia_minima',
      );
    sinFuga(await a(id, h, [300, 305], 1, '600000.00'), 200, 'cumple');
    niega(await a(id, h, [300, 303], 2, '360000.00'), 'reserva.estancia_minima');
  });
});
