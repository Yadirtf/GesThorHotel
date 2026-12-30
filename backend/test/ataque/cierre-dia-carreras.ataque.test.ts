import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { cuerpo, descuadradas, mover } from './apoyo-cambios';
import {
  AYER,
  cerrados,
  cerrar,
  conAviso,
  contradichas,
  FUGA_CIERRE,
  INTACTA,
  limpiarCierres,
  marca,
  marcada,
  niega,
  noche,
  pedido,
  quedo,
  reservada,
  sinCierres,
  sinFuga,
} from './apoyo-cierre';
import { registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, deshacer, limpiasEnVenta, llegar, pedido as aLlegar } from './apoyo-llegadas';
import {
  cruces,
  despedir,
  type Empleado,
  pedido as aVender,
  recepcionistas,
  RESERVAS,
  reservar,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cerrar el día a la vez que cambia la reserva (#109): nunca alguien alojado y marcado, ni un 500. */
const registro = registroDesde().length;
const { hotelA } = inject('entorno');
let personal: Empleado[];
let t: Awaited<ReturnType<typeof limpiasEnVenta>>;
let [turno, usadas] = [0, 0];

usarIpsDesde(54528);
beforeAll(async () => {
  await limpiarCierres();
  personal = await recepcionistas(16);
  t = await limpiasEnVenta(await como('dueno'), 50);
});
afterAll(async () => {
  await despedir();
  await limpiarCierres();
});
beforeEach(async () => {
  await sinCierres();
});
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
/** No llegó anoche, en una habitación que nadie más usa en este archivo. */
async function una() {
  const habitacionId = t.ids[(usadas += 1) - 1]!;
  return { habitacionId, id: await reservada(hotelA.empresaId, habitacionId) };
}
/** Las dos a la vez, con salidas corridas para que gane una u otra. */
const aLaVez = (
  i: number,
  uno: () => Promise<Respuesta>,
  otro: () => Promise<Respuesta>,
): Promise<[Respuesta, Respuesta]> =>
  Promise.all([esperar((i % 3) * 3).then(uno), esperar(((i >> 1) % 3) * 4).then(otro)]);
const CERRADO = [AYER];

describe('contra la reserva', () => {
  it('el check-in: o se aloja o no llegó, y si se aloja no se cierra el día', async () => {
    for (let i = 0; i < 9; i += 1) {
      await sinCierres();
      const { id } = await una();
      const [cierre, llego] = await aLaVez(
        i,
        () => cerrar(alguien(), pedido([marca(id)])),
        () => llegar(alguien(), id, aLlegar({ yaEstaba: true })),
      );
      expect([cierre.estado, llego.estado].sort(), llego.texto).toEqual([200, 409]);
      if (llego.estado === 200) niega(cierre, 'cierre.cambio');
      else expect(llego.json?.codigo).toBe('reserva.ya_cancelada');
      expect(await quedo(id)).toEqual(
        llego.estado === 200 ? { ...INTACTA, llego: true } : marcada(),
      );
      expect(await cerrados(hotelA.sedeId)).toEqual(llego.estado === 200 ? [] : CERRADO);
    }
  });

  it('deshacer el check-in: se marca solo si ya no estaba alojado', async () => {
    for (let i = 0; i < 6; i += 1) {
      await sinCierres();
      const { id } = await una();
      const llegadaId = await alojada(alguien(), id, { yaEstaba: true });
      const [cierre, deshecha] = await aLaVez(
        i,
        () => cerrar(alguien(), pedido([marca(id)])),
        () => deshacer(alguien(), id, llegadaId),
      );
      sinFuga(deshecha, 200, 'deshacer');
      if (cierre.estado !== 200) niega(cierre, 'cierre.cambio');
      expect(await quedo(id)).toEqual(cierre.estado === 200 ? marcada() : INTACTA);
    }
  });

  it('cancelarla: un solo motivo y un solo cobro', async () => {
    for (let i = 0; i < 8; i += 1) {
      await sinCierres();
      const { id } = await una();
      const motivo = i % 2 ? 'no-show' : 'hotel';
      const [cierre, cancelada] = await aLaVez(
        i,
        () => cerrar(alguien(), pedido([marca(id)])),
        () =>
          alguien()('POST', `${RESERVAS}/${id}/cancelacion`, { motivo, penalidadVista: '0.00' }),
      );
      const ambas = [cierre.estado, cancelada.estado].sort();
      expect(ambas, cancelada.texto).toEqual(motivo === 'hotel' ? [200, 409] : [200, 200]);
      const q = await quedo(id);
      if (motivo === 'hotel' && cancelada.estado === 200) {
        niega(cierre, 'cierre.cambio');
        expect(q).toEqual({ ...INTACTA, cancelada: 'hotel 0.00', suelta: true });
      } else expect(q).toEqual(marcada());
    }
  });

  it('alargarla: si ya vale más, no se marca con el cobro viejo', async () => {
    await conAviso(hotelA.sedeId, 1);
    for (let i = 0; i < 8; i += 1) {
      await sinCierres();
      const { id, habitacionId } = await una();
      const fechas = { entrada: noche(-1), salida: noche(2), totalVisto: '320000.00' };
      const [cierre, larga] = await aLaVez(
        i,
        // Alargar calcula el precio antes de su turno: sin ventaja, siempre perdería.
        () => esperar(i * 6).then(() => cerrar(alguien(), pedido([marca(id, '40000.00')]))),
        () => mover(alguien(), id, cuerpo(habitacionId, [0, 1], fechas)),
      );
      expect([cierre.estado, larga.estado].sort(), larga.texto).toEqual([200, 409]);
      if (larga.estado === 200) niega(cierre, 'cierre.cambio');
      else expect(larga.json?.codigo, larga.texto).toBe('reserva.ya_cancelada');
      expect(await quedo(id)).toEqual(larga.estado === 200 ? INTACTA : marcada('40000.00'));
    }
    await conAviso(hotelA.sedeId, null);
  });

  it('correrla para que no la alcance el cierre no se puede, y vender lo que suelta no se cruza', async () => {
    for (let i = 0; i < 6; i += 1) {
      await sinCierres();
      const { id, habitacionId } = await una();
      const [cierre, otra] = await aLaVez(
        i,
        () => cerrar(alguien(), pedido([marca(id)])),
        () => {
          const [entrada, salida] = [noche(0), noche(2)];
          const fechas = { habitacionId, entrada, salida };
          return i % 2
            ? reservar(alguien(), aVender(t.tipoId, fechas))
            : mover(alguien(), id, cuerpo(habitacionId, [0, 1], { ...fechas, totalVisto: null }));
        },
      );
      sinFuga(cierre, 200, 'cierre');
      expect(i % 2 ? [201, 409] : [409], otra.texto).toContain(otra.estado);
      expect(await quedo(id)).toEqual(marcada());
    }
  });
});

it('al final nadie quedó alojado y marcado, ni cruzado, ni con noches de más, ni hubo errores', async () => {
  expect([await contradichas(), await cruces(), await descuadradas()]).toEqual([0, 0, 0]);
  const nuevo = registroDesde(registro);
  expect(nuevo).not.toMatch(/"level":(50|60)|deadlock|40P01|"estado":500/);
  expect(nuevo).not.toMatch(new RegExp(FUGA_CIERRE.source.split('|').slice(0, 3).join('|')));
});
