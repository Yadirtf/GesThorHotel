import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cancelar, limpiar } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import {
  agregar,
  crear,
  habitaciones,
  integros,
  niega,
  pedidoGrupo,
  porTurnos,
  sinFuga,
  sinVender,
  vendido,
  venta,
} from './apoyo-grupos';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, sembrarFicha } from './apoyo-huespedes';
import {
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Repetir y mezclar ids en grupos (#93): el mismo pedido no vende dos veces y otro con esos ids se rechaza. */
const marca = registroDesde().length;
let personal: Empleado[];
let tipo: TipoSembrado;
let chico: TipoSembrado;
const quien = porTurnos(() => personal);

usarIpsDesde(9216);
beforeAll(async () => {
  await limpiarHuespedes();
  await limpiar();
  tipo = await enVenta(await como('dueno'), 30);
  chico = await enVenta(await como('dueno'), 3);
  personal = await recepcionistas(12);
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
});

describe('el mismo grupoId', () => {
  it('idéntico, en mayúsculas o en otro orden: el mismo grupo, aunque ya no haya precio', async () => {
    const { p, r } = await vendido(quien(), tipo.tipoId, 3);
    const alta = (s: string) => s.toUpperCase();
    const lista = habitaciones(tipo.tipoId, 0).concat(p.habitaciones as never);
    await consultar('UPDATE tarifas_base SET precio = 500000 WHERE tipo_id = $1', [tipo.tipoId]);
    try {
      await sinVender(async () => {
        for (const otro of [
          p,
          { ...p, grupoId: alta(p.grupoId) },
          { ...p, habitaciones: [...lista].reverse() },
          { ...p, habitaciones: lista.map((h) => ({ ...h, reservaId: alta(h.reservaId) })) },
        ]) {
          const otra = await crear(quien(), otro);
          expect([otra.estado, otra.json]).toEqual([201, r.json]);
        }
      });
    } finally {
      await consultar('UPDATE tarifas_base SET precio = 120000 WHERE tipo_id = $1', [tipo.tipoId]);
    }
  });

  it('con cualquier dato cambiado: 409 y no vende ni cambia nada', async () => {
    const leido = await ponerContacto('hotelA');
    const [ana, eva] = [await sembrarFicha('hotelA', leido), await sembrarFicha('hotelA', leido)];
    const { p } = await vendido(quien(), tipo.tipoId, 2, { responsableId: ana.huespedId });
    const lista = p.habitaciones as ReturnType<typeof habitaciones>;
    const [a, b] = lista as [(typeof lista)[0], (typeof lista)[0]];
    const nuevas = habitaciones(tipo.tipoId, 1);
    await sinVender(async () => {
      for (const cambio of [
        { responsableId: null },
        { responsableId: eva.huespedId },
        { responsableId: randomUUID() },
        { entrada: dia(11), totalVisto: '240000.00' },
        { salida: dia(13), totalVisto: '720000.00' },
        { entrada: dia(20), salida: dia(22) },
        { planId: randomUUID() },
        { totalVisto: '480000.01' },
        { totalVisto: '0480000.00' },
        { habitaciones: [a, { ...b, personas: 1 }] },
        { habitaciones: [a, { ...b, tipoId: chico.tipoId }] },
        { habitaciones: habitaciones(tipo.tipoId, 2) },
        { habitaciones: [a, ...nuevas] },
        { habitaciones: [a, b, ...nuevas], totalVisto: '720000.00' },
      ]) {
        const muestra = JSON.stringify(cambio);
        niega(await crear(quien(), { ...p, ...cambio }), 409, 'grupo.id_en_uso', muestra);
      }
    });
  });

  it('solo una parte de lo que ya se vendió: no vende nada y muestra el grupo entero', async () => {
    const { p, r } = await vendido(quien(), tipo.tipoId, 3);
    await sinVender(async () => {
      const parte = p.habitaciones.slice(0, 2);
      const otra = await crear(quien(), { ...p, habitaciones: parte, totalVisto: '480000.00' });
      expect([otra.estado, otra.json]).toEqual([201, r.json]);
    });
  });

  it('agregar repetido no vende otra vez; con otros datos o más habitaciones, 409', async () => {
    const { p } = await vendido(quien(), tipo.tipoId);
    const mas = venta(habitaciones(tipo.tipoId, 2));
    const primera = await agregar(quien(), p.grupoId, mas);
    sinFuga(primera, 201, 'agregar');
    expect(primera.json).toMatchObject({ total: '960000.00' });
    await sinVender(async () => {
      const otra = await agregar(quien(), p.grupoId, mas);
      expect([otra.estado, otra.json]).toEqual([201, primera.json]);
      for (const cambio of [
        { totalVisto: '1.00' },
        { habitaciones: [...mas.habitaciones, ...habitaciones(tipo.tipoId, 1)] },
        { entrada: dia(20), salida: dia(22) },
      ]) {
        const r = await agregar(quien(), p.grupoId, { ...mas, ...cambio });
        niega(r, 409, 'reserva.id_en_uso', JSON.stringify(cambio));
      }
      // Y el primer envío, llegado tarde, tampoco abre ni vende otro.
      expect((await crear(quien(), p)).estado).toBe(201);
    });
  });

  it('después de cancelar una, repetir el envío no la revive', async () => {
    const { p, ids } = await vendido(quien(), tipo.tipoId);
    sinFuga(await cancelar(quien(), ids[0]!), 200, 'cancelar');
    await sinVender(async () => {
      const r = await crear(quien(), p);
      sinFuga(r, 201, 'reintento');
      expect(r.json?.total).toBe('240000.00');
    });
  });
});

describe('una reserva suelta y un grupo', () => {
  it('no se mete una suelta en un grupo ni una de otro grupo, ni al revés', async () => {
    const suelta = await vendida(quien(), tipo.tipoId);
    const uno = await vendido(quien(), tipo.tipoId);
    const otro = await vendido(quien(), tipo.tipoId);
    const [nueva] = habitaciones(tipo.tipoId, 1);
    const de = (reservaId: string) => ({ ...nueva, reservaId });
    await sinVender(async () => {
      for (const id of [suelta.p.reservaId, uno.ids[0]!]) {
        const mezcla = pedidoGrupo([nueva, de(id)]);
        niega(await crear(quien(), mezcla), 409, 'reserva.id_en_uso', id);
        const r = await agregar(quien(), otro.p.grupoId, venta([de(id)]));
        niega(r, 409, 'reserva.id_en_uso', id);
      }
      const r = await reservar(quien(), pedido(tipo.tipoId, { reservaId: uno.ids[0] }));
      niega(r, 409, 'reserva.id_en_uso');
      sinFuga(
        await reservar(quien(), pedido(tipo.tipoId, { grupoId: uno.p.grupoId })),
        400,
        'grupoId',
      );
    });
  });
});

it('al final no queda nada a medias ni errores del servidor', async () => {
  await integros();
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
