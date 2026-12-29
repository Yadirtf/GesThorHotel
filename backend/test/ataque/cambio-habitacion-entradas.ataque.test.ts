import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  estancia,
  FUGA_CAMBIO,
  intacto,
  limpiasDe,
  type Limpias,
  niega,
  pasar,
  paso,
  pedido,
  primero,
  rutaHabitacion,
  sinFuga,
  tramo,
  ver,
} from './apoyo-cambio-habitacion';
import { dia } from './apoyo-disponibilidad';
import { registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { limpiarPines } from './apoyo-pin';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos torcidos, repeticiones, topes y lo que se dice al cambiar de habitación (#103). */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let dueno: Llamar;
let h: Limpias;
let turno = 0;
const alguien = (): Empleado => primero(personal.slice((turno = (turno + 1) % personal.length)));
const limpiar = async () => {
  await limpiarPines();
  await limpiarTraslados();
  await limpiarHuespedes();
};

usarIpsDesde(48384);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  h = await limpiasDe(dueno, 16);
  personal = await recepcionistas(6);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

it('tipos raros, campos de más y un motivo escrito a mano: 400 y nada cambia', async () => {
  const { id } = await h.adentro(alguien().llamar);
  const c = h.libre();
  const con = (cambios: object): unknown => ({ ...pedido(c), ...cambios });
  const malos: unknown[] = [
    ...[
      null,
      [],
      {},
      'x',
      7,
      [pedido(c)],
      { habitacionId: c },
      { versionVista: 2, motivo: 'dano' },
    ],
    ...[
      null,
      1,
      '',
      'x',
      [c],
      { id: c },
      true,
      ` ${c}`,
      `${c}\u0000`,
      `${c}' OR 1=1--`,
      `{${c}}`,
    ].map((x) => con({ habitacionId: x })),
    ...[null, '2', 0, -1, 2.5, 2_147_483_648, 1e300, [2], true, {}].map((x) =>
      con({ versionVista: x }),
    ),
    ...[null, '', 'Dano', 'dano ', 'Pedro Pérez 300 123 4567', ['dano'], 1, {}, 'constructor'].map(
      (x) => con({ motivo: x }),
    ),
    ...[
      'empresaId',
      'sedeId',
      'reservaId',
      'desde',
      'habitacionDesde',
      'precio',
      'forzar',
      'nota',
    ].map((k) => con({ [k]: id })),
    JSON.parse(`{"habitacionId":"${c}","versionVista":2,"motivo":"dano","__proto__":{"a":1}}`),
  ];
  await intacto(async () => {
    for (const cuerpo of malos)
      sinFuga(
        await alguien().llamar('PUT', rutaHabitacion(id), cuerpo),
        400,
        JSON.stringify(cuerpo).slice(0, 90),
      );
    const cabeceras = () => ({
      ...{ Authorization: `Bearer ${alguien().token}`, 'X-Gesthor-Sede': hotelA.sedeId },
    });
    for (const [crudo, esperados] of [
      ['{"habitacionId":', [400]],
      ['', [400]],
      [`{"habitacionId":"${'a'.repeat(3_000_000)}"}`, [413]],
      ['['.repeat(50_000), [400]],
    ] as const) {
      const r = await pedir('PUT', rutaHabitacion(id), {
        ...{ crudo, cabeceras: cabeceras(), desde: ipNueva() },
      });
      expect(esperados, r.texto.slice(0, 100)).toContain(r.estado);
      sinFuga(r, r.estado, 'crudo');
    }
    for (const raro of ['x', `${id}'--`, '%00', '..%2f..', `${id}%20`, '%F0%9F%8F%A8'])
      for (const r of [await pasar(alguien().llamar, raro, c), await ver(alguien().llamar, raro)])
        expect([400, 404], raro).toContain(r.estado);
    for (const metodo of ['POST', 'PATCH', 'DELETE'])
      sinFuga(await alguien().llamar(metodo, rutaHabitacion(id), pedido(c)), 404, metodo);
  });
});

it('repetirlo no cambia nada más; con la versión vieja y otro destino, 409', async () => {
  const { id, a } = await h.adentro(alguien().llamar);
  const [c, d] = [h.libre(), h.libre()];
  await intacto(async () => {
    for (const versionVista of [1, 3, 2_147_483_647])
      niega(
        await pasar(alguien().llamar, id, c, { versionVista }),
        409,
        'reserva.cambio_entretanto',
      );
  });
  const uno = await paso(alguien().llamar, id.toUpperCase(), c.toUpperCase());
  await intacto(async () => {
    for (const cambios of [{}, { versionVista: 1 }, { versionVista: 3 }, { motivo: 'lo-pidio' }])
      expect((await paso(alguien().llamar, id, c, cambios)).json).toEqual(uno.json);
    niega(await pasar(alguien().llamar, id, d), 409, 'reserva.cambio_entretanto');
    niega(await pasar(alguien().llamar, id, a), 409, 'reserva.cambio_entretanto');
  });
  expect(await estancia(id)).toEqual({
    ...{ habitacion: c, desde: dia(0), dejadas: [tramo(a, -1, 0)], version: 3, avisos: 1 },
  });
  // Pasó a otra: el primer pedido, que se había quedado en el camino, no lo devuelve.
  await paso(alguien().llamar, id, d, { versionVista: 3 });
  await intacto(async () =>
    niega(await pasar(alguien().llamar, id, c), 409, 'reserva.cambio_entretanto'),
  );
});

it('ni un 500 ni nombres de la base en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  expect(registroDesde(marca)).not.toMatch(FUGA_CAMBIO);
});
