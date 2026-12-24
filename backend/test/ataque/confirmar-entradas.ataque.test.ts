import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { liberar, sinTocar, vencer } from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import {
  confirmado,
  confirmar,
  enBase,
  FUGA_CONFIRMAR,
  integros,
  type Lote,
  lote,
  niega,
  otroId,
  pedidoDe,
  pendientes,
  sinFuga,
} from './apoyo-confirmar';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { agregar, crear, habitaciones, pedidoGrupo, porTurnos } from './apoyo-grupos';
import { registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { precios, TARIFAS, temporada, TEMPORADAS } from './apoyo-tarifas';
import { usarIpsDesde } from './cliente';

/** Qué se puede confirmar de un lote (#93, ADR-0027 puntos 17 a 19): sus noches, sus habitaciones, el precio de hoy. */
const { hotelB } = inject('entorno');
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let tipo: TipoSembrado;
let otro: TipoSembrado;
const quien = porTurnos(() => personal);

usarIpsDesde(14592);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  tipo = await enVenta(dueno, 40);
  otro = await enVenta(dueno, 5);
  personal = await recepcionistas(16);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

describe('lo que no estaba apartado', () => {
  it('otras noches, aunque se crucen o el precio cuadre: como si el lote no existiera', async () => {
    const l = await lote(quien(), tipo.tipoId, 2);
    await sinTocar(async () => {
      for (const [desde, hasta] of [
        [10, 11],
        [11, 12],
        [9, 12],
        [10, 13],
        [9, 13],
        [20, 22],
      ] as const) {
        const totalVisto = `${120_000 * (hasta - desde)}.00`;
        const cambios = { entrada: dia(desde), salida: dia(hasta), totalVisto };
        niega(await confirmar(quien(), l, 1, cambios), 404, 'bloqueo.no_encontrado');
      }
      sinFuga(await confirmar(quien(), l, 1, { salida: dia(10) }), 400, 'cero noches');
    });
  });

  it('más de las apartadas, de otro tipo o mezcladas: ninguna, aunque haya libres', async () => {
    const l = await lote(quien(), tipo.tipoId, 2);
    const deOtro = habitaciones(otro.tipoId, 1);
    await sinTocar(async () => {
      niega(await confirmar(quien(), l, 3), 409, 'grupo.sin_cupo', 'tres de dos');
      const ajenas = await confirmar(quien(), l, 1, { habitaciones: deOtro });
      niega(ajenas, 409, 'grupo.sin_cupo', 'otro tipo');
      const mezcla = [...habitaciones(tipo.tipoId, 1), ...deOtro];
      const r = await confirmar(quien(), l, 2, { habitaciones: mezcla });
      niega(r, 409, 'grupo.sin_cupo', 'mezcla');
    });
  });

  it('vencido, liberado o ya confirmado: 409, y una parte no alcanza para lo que falta', async () => {
    const [vencido, suelto, hecho, parte] = [
      await lote(quien(), tipo.tipoId),
      await lote(quien(), tipo.tipoId),
      await lote(quien(), tipo.tipoId),
      await lote(quien(), tipo.tipoId, 3),
    ];
    await vencer(vencido.bloqueoId);
    sinFuga(await liberar(quien(), suelto.bloqueoId), 200, 'liberar');
    await confirmado(quien(), hecho);
    expect(pendientes((await confirmado(quien(), parte, 2)).r)).toBe(1);
    await sinTocar(async () => {
      for (const l of [vencido, suelto, hecho])
        niega(await confirmar(quien(), l), 409, 'bloqueo.ya_liberado');
      niega(await confirmar(quien(), parte, 2), 409, 'grupo.sin_cupo');
    });
    expect(pendientes((await confirmado(quien(), parte)).r)).toBe(0);
    expect((await enBase(parte.bloqueoId)).soltado).toBe(true);
  });
});

describe('el dinero', () => {
  it('con el precio que se vio antes de que subiera: 409; con el de ahora sí', async () => {
    const caro = await enVenta(dueno, 2);
    const l = await lote(quien(), caro.tipoId, 2);
    const nuevos = { precios: precios(caro.tipoId, '150000') };
    sinFuga(await dueno('PATCH', TARIFAS, nuevos), 200, 'subir');
    await sinTocar(async () => {
      for (const totalVisto of ['240000.00', '0.00', '299999.99', '300000.01'])
        niega(await confirmar(quien(), l, 1, { totalVisto }), 409, 'reserva.precio_cambio');
      for (const totalVisto of [
        300000,
        '-300000.00',
        '300000.000',
        '3e5',
        '',
        null,
        '9'.repeat(400),
      ])
        sinFuga(await confirmar(quien(), l, 1, { totalVisto }), 400, String(totalVisto));
      const conPlan = await confirmar(quien(), l, 1, { planId: otroId() });
      niega(conPlan, 409, 'reserva.plan_no_disponible');
      const muchas = [{ ...habitaciones(caro.tipoId, 1)[0], personas: 9 }];
      sinFuga(await confirmar(quien(), l, 1, { habitaciones: muchas }), 400, 'más personas');
    });
    await confirmado(quien(), l, 1, { totalVisto: '300000.00' });
  });

  it('el lote no sirve para saltarse la estancia mínima en lo que no es suyo', async () => {
    const [l, suelto] = [await lote(quien(), otro.tipoId), await lote(quien(), otro.tipoId)];
    sinFuga(await liberar(quien(), suelto.bloqueoId), 200, 'liberar');
    const t = temporada(otro.tipoId, { desde: dia(9), hasta: dia(13), estanciaMinima: 5 });
    const alta = { ...t, precios: precios(otro.tipoId, '120000') };
    sinFuga(await dueno('POST', TEMPORADAS, alta), 201, 'temporada');
    await sinTocar(async () => {
      niega(await confirmar(quien(), suelto), 409, 'bloqueo.ya_liberado');
      niega(await confirmar(quien(), l, 2), 409, 'grupo.sin_cupo');
      const libre = await confirmar(quien(), l, 1, { bloqueoId: undefined });
      niega(libre, 409, 'reserva.estancia_minima');
    });
    await confirmado(quien(), l);
    sinFuga(await dueno('DELETE', `${TEMPORADAS}/${t.temporadaId}`), 204, 'quitar');
  });
});

describe('cuerpos hostiles', () => {
  let l: Lote;
  beforeAll(async () => {
    l = await lote(quien(), tipo.tipoId, 2);
  });

  it('un bloqueoId raro, campos de más o ids repetidos: 400', () =>
    sinTocar(async () => {
      const una = habitaciones(tipo.tipoId, 1)[0];
      for (const cambio of [
        ...[
          '',
          'x',
          7,
          null,
          true,
          {},
          [l.bloqueoId],
          `${l.bloqueoId}'--`,
          `${l.bloqueoId}\u0000`,
        ].map((bloqueoId) => ({ bloqueoId })),
        { habitaciones: [una, una] },
        { habitaciones: [{ ...una, habitacionId: tipo.ids[0] }] },
        { habitaciones: habitaciones(tipo.tipoId, 21) },
        { habitaciones: [] },
        { confirmada: true },
        { soltado: false },
        { empresaId: hotelB.empresaId },
        { sedeId: hotelB.sedeId },
        { grupoId: l.grupoId },
        { hasta: dia(9) },
        { constructor: { prototype: {} } },
      ])
        sinFuga(await confirmar(quien(), l, 1, cambio), 400, JSON.stringify(cambio).slice(0, 80));
      const nuevo = pedidoGrupo(habitaciones(tipo.tipoId, 2), { bloqueoId: l.bloqueoId });
      sinFuga(await crear(quien(), nuevo), 400, 'al crear un grupo');
    }));

  it('en mayúsculas es el mismo lote', async () => {
    const { bloqueoId } = l;
    const cuerpo = pedidoDe(l, 1, { bloqueoId: bloqueoId.toUpperCase() });
    sinFuga(await agregar(quien(), l.grupoId.toUpperCase(), cuerpo), 201, 'mayúsculas');
    expect((await enBase(bloqueoId)).confirmadas).toHaveLength(1);
  });
});

it('todo quedó completo y el registro no guarda errores ni nada interno', async () => {
  await integros();
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  expect(registroDesde(marca)).not.toMatch(FUGA_CONFIRMAR);
});
