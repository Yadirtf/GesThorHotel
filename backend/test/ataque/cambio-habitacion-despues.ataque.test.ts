import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  enOrden,
  estadoDe,
  estancia,
  limpiasDe,
  type Limpias,
  niega,
  pasar,
  paso,
  sinFuga,
  tramo,
} from './apoyo-cambio-habitacion';
import { cuerpo, mover } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { marcar } from './apoyo-estados';
import { turnos } from './apoyo-folios';
import { HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { limpias } from './apoyo-llegadas';
import { reparto } from './apoyo-reparto';
import {
  despedir,
  type Empleado,
  pedido as venta,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { quienesSalen, salio, volver } from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Qué pasa después con cada habitación cuando el huésped cambia de una a otra (#103). */
const marca = registroDesde().length;
let personal: Empleado[];
let dueno: Llamar;
let h: Limpias;
const alguien = turnos(() => personal);
const vender = (habitacionId: string, desde: number, hasta: number, tipoId = h.tipoId) =>
  reservar(
    alguien(),
    venta(tipoId, {
      ...{ habitacionId, entrada: dia(desde), salida: dia(hasta) },
      totalVisto: `${120_000 * (hasta - desde)}.00`,
    }),
  );

usarIpsDesde(49920);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  h = await limpiasDe(dueno, 50);
  personal = await recepcionistas(6);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('lo que durmió no se vende ni se pierde', () => {
  it('la noche de ayer en la que dejó no se vende, la de hoy sí, y no se elimina con historia', async () => {
    const { id, a } = await h.adentro(alguien());
    const c = h.libre();
    await paso(alguien(), id, c);
    niega(await vender(a, -1, 0), 409, 'reserva.habitacion_ocupada');
    niega(await vender(a, -1, 2), 409, 'reserva.habitacion_ocupada');
    niega(await vender(c, 1, 2), 409, 'reserva.habitacion_ocupada');
    expect(await estadoDe(a)).toBe('sucia');
    const borrar = await dueno('DELETE', `${HABITACIONES}/${a}`);
    niega(borrar, 409, 'habitacion.con_historia');
    // Se puede sacar del inventario: el calendario sigue diciendo quién durmió ahí.
    expect((await dueno('POST', `${HABITACIONES}/${a}/desactivar`)).estado).toBe(204);
    const hoja = await alguien()('GET', `/api/v1/calendario?desde=${dia(-1)}&noches=7`);
    expect(hoja.estado, hoja.texto.slice(0, 200)).toBe(200);
    const suya = (hoja.json?.habitaciones as { habitacionId: string; dejadas: object[] }[]).find(
      (x) => x.habitacionId === a,
    );
    expect(suya?.dejadas).toEqual([{ reservaId: id, desde: dia(-1), hasta: dia(0) }]);
    niega(
      await pasar(alguien(), id, a, { versionVista: 3 }),
      409,
      'reserva.habitacion_no_disponible',
    );
    await enOrden();
  });

  it('pasa a donde otro durmió anoche y ya se fue, y después puede alargar', async () => {
    const salen = await quienesSalen(dueno, 1);
    const otro = await salen.pagada(alguien());
    await salio(alguien(), otro.id);
    await limpias([otro.habitacionId]);
    const { id } = await h.adentro(alguien(), -1, 1);
    await paso(alguien(), id, otro.habitacionId);
    const alargar = cuerpo(otro.habitacionId, [-1, 2], {
      ...{ versionVista: 3, totalVisto: '360000.00' },
    });
    sinFuga(await mover(alguien(), id, alargar), 200, 'alargar');
    await enOrden();
  });

  it('deshacer el check-out de quien estaba antes no lo mete con el nuevo', async () => {
    const salen = await quienesSalen(dueno, 1);
    const otro = await salen.pagada(alguien());
    const salidaId = await salio(alguien(), otro.id);
    await limpias([otro.habitacionId]);
    const { id } = await h.adentro(alguien());
    await paso(alguien(), id, otro.habitacionId);
    niega(await volver(alguien(), otro.id, salidaId), 409, 'salida.habitacion_ocupada');
    expect(await estadoDe(otro.habitacionId)).toBe('limpia');
  });

  it('si vuelve a la que dejó, limpieza la ve ocupada por alguien que sigue, no por alguien que se va', async () => {
    const { id, a } = await h.adentro(alguien());
    await paso(alguien(), id, h.libre());
    await limpias([a]);
    await paso(alguien(), id, a, { versionVista: 3 });
    expect((await reparto(dueno))[a]?.situacion).not.toMatch(/^sale/);
  });

  it('diez vueltas el mismo día anotan una sola noche y las dejan sucias', async () => {
    const { id, a } = await h.adentro(alguien());
    const c = h.libre();
    for (let i = 0; i < 10; i += 1) {
      const [de, hacia] = i % 2 ? [c, a] : [a, c];
      await paso(alguien(), id, hacia, { versionVista: 2 + i });
      expect(await estadoDe(de)).toBe('sucia');
      niega(
        await pasar(alguien(), id, de, { versionVista: 3 + i }),
        409,
        'llegada.habitacion_no_lista',
      );
      expect((await marcar(alguien(), de, 'limpia', 'sucia')).estado).toBe(204);
    }
    expect(await estancia(id)).toMatchObject({
      ...{ habitacion: a, desde: dia(0), dejadas: [tramo(a, -1, 0)], avisos: 10 },
    });
    await enOrden();
    niega(await pasar(alguien(), randomUUID(), c), 404, 'reserva.no_encontrada');
  });
});

it('ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
