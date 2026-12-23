import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { registroEnBase } from './apoyo-auditoria';
import { cotizar, cuerpo, limpiar, mover, sinCambios, sinFuga } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import {
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { pedir, usarIpsDesde } from './cliente';

/** Cuerpos y consultas hostiles al mover o cambiar fechas (#85), y qué queda del huésped en la actividad. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let rosa: Empleado;
let mio: TipoSembrado;
let mia: string;

usarIpsDesde(2816);
beforeAll(async () => {
  await limpiarHuespedes();
  await limpiar();
  mio = await enVenta(await como('dueno'), 3);
  rosa = (await recepcionistas(1))[0]!;
  mia = (await vendida(rosa.llamar, mio.tipoId, { habitacionId: mio.ids[0] })).p.reservaId;
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
});

describe('entradas', () => {
  it('campos de más, tipos cambiados y valores imposibles: 400 y nada cambia', async () => {
    const [otra] = await recepcionistas(1);
    const personal = await recepcionistas(3);
    let turno = 0;
    const llamar: Llamar = (...x) => personal[(turno += 1) % 3]!.llamar(...x);
    const bien = cuerpo(mio.ids[2]!, undefined, { versionVista: 1 });
    const sin = (campo: string) =>
      Object.fromEntries(Object.entries(bien).filter(([k]) => k !== campo));
    await sinCambios(async () => {
      for (const malo of [
        ...[
          'empresaId',
          'sedeId',
          'reservaId',
          'version',
          'total',
          'precio',
          'noches',
          'conPin',
        ].map((k) => ({ ...bien, [k]: hotelB.empresaId })),
        ...Object.keys(bien).map(sin),
        ...[0, -1, 1.5, '2', null, 2_147_483_648, 1e300, [2], true].map((versionVista) => ({
          ...bien,
          versionVista,
        })),
        ...[
          240000,
          '240000',
          '-240000.00',
          '2.4e5',
          '240000.000',
          '',
          'NaN',
          ['240000.00'],
          {},
          false,
        ].map((totalVisto) => ({ ...bien, totalVisto })),
        ...[null, 5, [mio.ids[2]], {}, `${mio.ids[2]}' OR 1=1`, '\u0000'].map((habitacionId) => ({
          ...bien,
          habitacionId,
        })),
        ...[
          '2026-02-30',
          '2026-1-1',
          'mañana',
          '',
          5,
          null,
          [dia(12)],
          '٢٠٢٦-١٢-٣٠',
          `${dia(12)}T00:00`,
          '-infinity',
          '99999-01-01',
        ].map((salida) => ({ ...bien, salida })),
        [],
        null,
        'x',
        [bien],
      ])
        sinFuga(await mover(llamar, mia, malo), 400, JSON.stringify(malo));
      for (const crudo of [
        '{',
        '{"a":'.repeat(2000),
        `{"__proto__":{"totalVisto":null},${JSON.stringify(bien).slice(1)}`,
      ]) {
        const cabeceras = {
          Authorization: `Bearer ${otra!.token}`,
          'X-Gesthor-Sede': hotelA.sedeId,
        };
        const r = await pedir('PUT', `${RESERVAS}/${mia}/estadia`, { crudo, cabeceras });
        sinFuga(r, 400, crudo.slice(0, 40));
      }
      const h = mio.ids[2]!;
      const ruta = `${RESERVAS}/${mia}/cambio?habitacionId=${h}&entrada=${dia(10)}&salida=${dia(12)}`;
      for (const cola of [
        '&sedeId=x',
        `&habitacionId=${h}`,
        `&salida=${dia(13)}`,
        '&entrada[]=1',
        '&__proto__[a]=1',
      ])
        sinFuga(await otra!.llamar('GET', ruta + cola), 400, cola);
      for (const dias of [
        [12, 10],
        [10, 10],
        [10, 400],
      ])
        expect((await cotizar(otra!.llamar, mia, h, dias)).estado, String(dias)).toBe(400);
      for (const dias of [
        [-1, 2],
        [3000, 3001],
      ])
        expect([400, 409]).toContain((await cotizar(otra!.llamar, mia, h, dias)).estado);
    });
  });

  it('la actividad guarda de dónde a dónde, nunca quién es el huésped', async () => {
    const f = await registrar(rosa.llamar, await ponerContacto('hotelA'), {
      nombres: 'Zenaida',
      apellidos: 'Oculta',
    });
    const { p } = await vendida(rosa.llamar, mio.tipoId, {
      ...{ huespedId: f.huespedId, habitacionId: mio.ids[0], entrada: dia(40), salida: dia(42) },
    });
    sinFuga(await mover(rosa.llamar, p.reservaId, cuerpo(mio.ids[1]!, [40, 42])), 200, 'mover');
    const hechos = (await registroEnBase(hotelA.empresaId, 'reservas.estadia-cambiada')).filter(
      (h) => h.todo.includes(p.reservaId),
    );
    expect(hechos).toHaveLength(1);
    expect(hechos[0]!.todo).toContain(rosa.cuentaId);
    const datos = new RegExp(`Zenaida|Oculta|${f.documento!.numero}|${f.telefono}`);
    expect(hechos[0]!.todo).not.toMatch(datos);
    expect(registroDesde(marca)).not.toMatch(datos);
    expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  });
});
