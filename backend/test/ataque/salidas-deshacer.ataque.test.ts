import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { cancelar, correr } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { pagar, pago, turnos } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, anotado as llegadaDe, deshacer, limpias, llegar, pedido } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas, RESERVAS, vendida } from './apoyo-reservas';
import {
  anotado,
  envejecer,
  niega,
  quienesSalen,
  type QuienesSalen,
  salio,
  salir,
  sinFuga,
  sinSalir,
  volver,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Deshacer el check-out (#102): el plazo, la habitación, la llegada que se anota tarde y lo que queda dicho. */
const PLAZO = 'salida.plazo_para_deshacer';
const DIA = 86_400;
let personal: Empleado[];
let h: QuienesSalen;
let jefa: Llamar;
const alguien = turnos(() => personal);

usarIpsDesde(44288);
const limpiar = async () => {
  await limpiarTraslados();
  await limpiarHuespedes();
};
beforeAll(async () => {
  await limpiar();
  h = await quienesSalen(await como('dueno'), 14);
  personal = await recepcionistas(4);
  jefa = (await administradoras(1))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

describe('el plazo', () => {
  it('recepción hasta el minuto 60; después la jefa, hasta el día siguiente; al otro, nadie', async () => {
    const { id } = await h.pagada(alguien());
    let salidaId = await salio(alguien(), id);
    await envejecer(salidaId, 59 * 60 + 50);
    sinFuga(await volver(alguien(), id, salidaId), 200, 'minuto 59');
    salidaId = await salio(alguien(), id);
    await envejecer(salidaId, 60 * 60 + 1);
    await sinSalir(async () => niega(await volver(alguien(), id, salidaId), 409, PLAZO));
    sinFuga(await volver(jefa, id, salidaId), 200, 'la jefa, el mismo día');
    // Deshecha hace rato: repetirlo sigue respondiendo lo mismo.
    sinFuga(await volver(alguien(), id, salidaId), 200, 'repetido');
    salidaId = await salio(alguien(), id);
    await envejecer(salidaId, 2 * DIA);
    await sinSalir(async () => {
      for (const quien of [alguien(), jefa]) niega(await volver(quien, id, salidaId), 409, PLAZO);
    });
    await envejecer(salidaId, DIA);
    niega(await volver(alguien(), id, salidaId), 409, PLAZO);
    sinFuga(await volver(jefa, id, salidaId), 200, 'la jefa, al día siguiente');
  });
});

describe('la habitación', () => {
  it('con quien sigue adentro no se deshace, ni la jefa', async () => {
    const { id, habitacionId } = await h.pagada(alguien());
    const salidaId = await salio(alguien(), id);
    const fechas = { habitacionId, entrada: dia(0), salida: dia(2) };
    const { p } = await vendida(alguien(), h.tipoId, fechas);
    await limpias([habitacionId]);
    await alojada(alguien(), p.reservaId);
    await sinSalir(async () => {
      for (const quien of [alguien(), jefa])
        niega(await volver(quien, id, salidaId), 409, 'salida.habitacion_ocupada');
    });
  });

  it('un check-out anotado tarde no ensucia la de quien ya está adentro', async () => {
    const { id, habitacionId } = await h.pagada(alguien());
    const fechas = { habitacionId, entrada: dia(0), salida: dia(2) };
    const { p } = await vendida(alguien(), h.tipoId, fechas);
    await correr(id, -2, -1);
    await limpias([habitacionId]);
    await alojada(alguien(), p.reservaId);
    await salio(alguien(), id);
    expect((await anotado(id)).estado).toBe('limpia');
  });
});

describe('la llegada que se anota después de la salida', () => {
  /** Reservó tres noches que ya pasaron y nadie dijo que llegó. */
  const olvidada = async (hasta = -1) => {
    const r = await h.sinLlegada(alguien());
    await correr(r.id, hasta - 2, hasta);
    return r;
  };
  it('solo diciendo que ya estaba, y sirve para cobrarle y cerrarla', async () => {
    const { id } = await olvidada();
    expect((await llegar(alguien(), id)).json?.codigo).toBe('llegada.fuera_de_fechas');
    await alojada(alguien(), id, { yaEstaba: true });
    const total = (await alguien()('GET', `${RESERVAS}/${id}/folio`)).json?.saldo as string;
    sinFuga(await pagar(alguien(), id, pago({ monto: total, saldoVisto: total })), 200, 'pagar');
    await salio(alguien(), id);
  });

  it('una cancelada o que no llegó no revive', async () => {
    const [cancelada, noShow] = [await h.sinLlegada(alguien()), await h.sinLlegada(alguien())];
    await correr(cancelada.id, 1, 2);
    sinFuga(await cancelar(alguien(), cancelada.id), 200, 'cancelar');
    const motivo = { motivo: 'no-show', penalidadVista: '0.00' };
    const r = await alguien()('POST', `${RESERVAS}/${noShow.id}/cancelacion`, motivo);
    sinFuga(r, 200, 'no llegó');
    await sinSalir(async () => {
      for (const { id } of [cancelada, noShow]) {
        const tarde = await llegar(alguien(), id, pedido({ yaEstaba: true }));
        expect(tarde.json?.codigo).toBe('reserva.ya_cancelada');
        niega(await salir(alguien(), id), 409, 'salida.sin_llegada');
      }
    });
  });

  it('si se anotó en la reserva que no era, la jefa la puede deshacer', async () => {
    const { id } = await olvidada();
    const llegadaId = await alojada(alguien(), id, { yaEstaba: true });
    const noVino = { motivo: 'no-show', penalidadVista: '0.00' };
    const cobro = await jefa('POST', `${RESERVAS}/${id}/cancelacion`, noVino);
    expect(cobro.json?.codigo).toBe('reserva.ya_llego');
    const r = await deshacer(jefa, id, llegadaId, 'reserva-equivocada');
    expect(r.estado, r.texto).toBe(200);
  });

  it('una de hace un año no se da por alojada', async () => {
    const { id } = await olvidada(-365);
    const r = await llegar(alguien(), id, pedido({ yaEstaba: true }));
    expect(r.estado, r.texto.slice(0, 200)).toBe(409);
  });
});

it('después del check-out no se cambia a nombre de quién quedó la estadía', async () => {
  const { id, llegadaId } = await h.pagada(alguien());
  const { huespedId } = await registrar(alguien(), await ponerContacto('hotelA'));
  await salio(alguien(), id);
  const { version } = await llegadaDe(id);
  const r = await llegar(alguien(), id, pedido({ llegadaId, huespedId, versionVista: version }));
  expect(r.estado, r.texto.slice(0, 200)).toBe(409);
});

it('el evento dice cuál estadía y nada más: ni huésped, ni empresa, ni valores', async () => {
  const { huespedId, telefono } = await registrar(alguien(), await ponerContacto('hotelA'));
  const { id } = await h.pagada(alguien(), { huespedId });
  const salidaId = await salio(alguien(), id);
  sinFuga(await volver(alguien(), id, salidaId, 'falta-un-consumo'), 200, 'deshacer');
  const cargas = await consultar<{ tipo: string; carga: Record<string, unknown> }>(
    `SELECT tipo, carga FROM plataforma.outbox WHERE carga->>'salidaId' = $1 ORDER BY ocurrido_en`,
    [salidaId],
  );
  const base = ['habitacion', 'numero', 'reservaId', 'salidaId'];
  expect(cargas.map((c) => Object.keys(c.carga).sort())).toEqual([
    base,
    ['habitacion', 'motivo', 'numero', 'reservaId', 'salidaId'],
  ]);
  const texto = JSON.stringify(cargas);
  for (const dato of [huespedId, telefono!, '120000', 'Sintética'])
    expect(texto).not.toContain(dato);
});
