import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras, anular } from './apoyo-anular';
import { cancelar, condiciones } from './apoyo-cambios';
import { devolucion, devolver } from './apoyo-devolver';
import { dia } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { cargar, consumo, folioDe, pagar, pago, turnos, ver } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { enSede } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { consumido, pagarCuenta, repartida } from './apoyo-repartos';
import { conToken, despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import {
  quienesSalen,
  type QuienesSalen,
  rutaSalida,
  salio,
  salir,
  sinFuga,
  sinSalir,
  volver,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { fiada, limpiarTraslados, pasada } from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** La factura de cada cuenta (#107, ADR-0041): quién la ve, que nadie la ponga y que no mienta. */
const { hotelA } = inject('entorno');
const PENDIENTE = { estado: 'pendiente_integracion' };
const COBRO = '48000.00';
let personal: Empleado[];
let jefa: Llamar;
let otraJefa: Llamar;
let h: QuienesSalen;
const alguien = turnos(() => personal);

const limpiar = async () => {
  await limpiarPines();
  await limpiarTraslados();
  await limpiarHuespedes();
};
usarIpsDesde(52736);
beforeAll(async () => {
  await limpiar();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  h = await quienesSalen(dueno, 24);
  personal = await recepcionistas(5);
  [jefa, otraJefa] = (await administradoras(2)).map((e) => e.llamar) as [Llamar, Llamar];
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const leer = (r: Respuesta): unknown[] => {
  sinFuga(r, 200, 'cuenta');
  return (r.json!.cuentas as { factura: unknown }[]).map((c) => c.factura);
};
const facturas = async (id: string) => leer(await ver(alguien(), id));
/** Cancelada hoy, antes de llegar: cobra $ 48.000. */
const cancelada = async (antes: (id: string) => Promise<unknown> = () => Promise.resolve()) => {
  const fechas = { entrada: dia(0), salida: dia(2), totalVisto: '240000.00' };
  const { id } = await h.sinLlegada(alguien(), fechas);
  await antes(id);
  sinFuga(await cancelar(alguien(), id, COBRO), 200, 'cancelar');
  return id;
};

describe('quién la ve y quién la pone', () => {
  it('ni otra empresa ni otra sede: lo mismo que una inventada', async () => {
    const { id } = await h.pagada(alguien());
    const salidaId = await salio(alguien(), id);
    const [deB] = (await recepcionistas(1, 'hotelB')) as [Empleado];
    const [dePlaya] = (await recepcionistas(1, 'hotelA', hotelA.sedeSinRol)) as [Empleado];
    for (const { llamar, token } of [deB, dePlaya]) {
      const nada = await ver(llamar, randomUUID());
      for (const r of [await ver(llamar, id), await salir(llamar, id, salidaId)]) {
        sinFuga(r, 404, 'ajena');
        expect(r.texto).toBe(nada.texto);
      }
      const r = await ver(conToken(token, hotelA.sedeId), id);
      expect([403, 404], r.texto).toContain(r.estado);
      expect(r.texto).not.toMatch(/factura|pendiente/);
    }
  });

  it('con PIN, solo el estado; y de una cancelada, nada', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const conPin = enSede((await abrirConPin(caja.cookie, await personaConPin())).token);
    const { id } = await h.pagada(alguien());
    for (const r of [await salir(conPin, id), await ver(conPin, id)]) {
      expect(r.json?.cuentas).toEqual([{ numero: 1, saldo: '0.00', factura: PENDIENTE }]);
      expect(r.texto).not.toMatch(/"integracion"|"cargos"|cufe|"nit"/i);
    }
    const otra = await ver(conPin, await cancelada());
    sinFuga(otra, 404, 'cancelada con PIN');
    expect(otra.texto).not.toMatch(/factura/);
  });

  it('nadie la manda en la salida, el pago, el consumo ni al deshacer', async () => {
    const { id } = await h.debiendo(alguien());
    const { id: fuera } = await h.pagada(alguien());
    const salidaId = await salio(alguien(), fuera);
    const deshacer = { salidaId, motivo: 'sigue-alojado' };
    const visto = { monto: '120000.00', saldoVisto: '120000.00' };
    await sinSalir(async () => {
      for (const factura of [null, PENDIENTE, { estado: 'emitida' }, 'emitida'])
        for (const r of [
          await alguien()('PUT', rutaSalida(id), { salidaId: randomUUID(), factura }),
          await pagar(alguien(), id, pago({ ...visto, factura })),
          await cargar(alguien(), id, consumo({ factura })),
          await alguien()('POST', `${rutaSalida(fuera)}/deshacer`, { ...deshacer, factura }),
        ])
          sinFuga(r, 400, JSON.stringify(factura));
    });
    expect([await facturas(id), await facturas(fuera)]).toEqual([[null], [PENDIENTE]]);
  });
});

describe('el check-out', () => {
  it('dos a la vez responden lo mismo, con un evento y sin datos personales', async () => {
    const { huespedId, telefono } = await registrar(alguien(), await ponerContacto('hotelA'));
    const { id } = await h.pagada(alguien(), { huespedId });
    const deEsta = () =>
      consultar<{ tipo: string; carga: Record<string, unknown> }>(
        `SELECT tipo, carga FROM plataforma.outbox WHERE carga->>'reservaId' = $1`,
        [id],
      );
    const { length: antes } = await deEsta();
    const mismo = randomUUID();
    const [a, b] = await Promise.all([salir(alguien(), id, mismo), salir(alguien(), id, mismo)]);
    expect([leer(a), leer(b)]).toEqual([[PENDIENTE], [PENDIENTE]]);
    expect(a.json).toEqual(b.json);
    const eventos = await deEsta();
    expect(eventos).toHaveLength(antes + 1);
    const cierre = eventos.find((e) => e.tipo === 'folios.estadia-cerrada')!;
    expect(Object.keys(cierre.carga).sort().join()).toBe('habitacion,numero,reservaId,salidaId');
    const texto = JSON.stringify(eventos.filter((e) => e.tipo.startsWith('folios.')));
    for (const dato of [huespedId, telefono!, 'Sintética', 'factura'])
      expect(texto).not.toContain(dato);
  });

  it('deshacerlo la vuelve null, repetir el viejo no la revive y otro sí', async () => {
    const { id } = await h.pagada(alguien());
    expect(await facturas(id)).toEqual([null]);
    const vieja = await salio(alguien(), id);
    for (let i = 0; i < 2; i += 1) expect(leer(await volver(alguien(), id, vieja))).toEqual([null]);
    sinFuga(await salir(alguien(), id, vieja), 409, 'la deshecha');
    expect(await facturas(id)).toEqual([null]);
    await salio(alguien(), id);
    expect(await facturas(id)).toEqual([PENDIENTE]);
  });

  it('dividida: la parte sin cargos no lleva, ni la que solo tuvo un consumo anulado', async () => {
    const { id } = await h.debiendo(alguien());
    const agua = await consumido(alguien(), id);
    await repartida(alguien(), id, 0, [null, 50, 0, 50], [agua, 0, 100]);
    sinFuga(await anular(jefa, id, 'consumos', agua), 200, 'anular el agua');
    for (const cuenta of [1, 3])
      sinFuga(await pagarCuenta(alguien(), id, cuenta, '60000.00'), 200, 'pagar');
    expect(await facturas(id)).toEqual([null, null, null]);
    await salio(alguien(), id);
    expect(await facturas(id)).toEqual([PENDIENTE, null, PENDIENTE]);
  });

  it('a cargo de una empresa o con el pago anulado después, sigue pendiente', async () => {
    const empresa = await fiada();
    const { id } = await h.debiendo(alguien(), { companiaId: empresa });
    await pasada(alguien(), id, empresa, { saldoVisto: '120000.00' });
    await salio(alguien(), id);
    expect(await facturas(id)).toEqual([PENDIENTE]);
    const otra = await h.pagada(alguien());
    await salio(alguien(), otra.id);
    const r = await anular(jefa, otra.id, 'pagos', otra.pagoId);
    expect(leer(r)).toEqual([PENDIENTE]);
  });
});

describe('cancelada con cobro', () => {
  it('sin pagar o a medias, null; pagada, pendiente', async () => {
    const id = await cancelada();
    expect(await facturas(id)).toEqual([null]);
    const casi = await pagarCuenta(alguien(), id, 1, COBRO, '47999.00');
    expect(leer(casi)).toEqual([null]);
    expect(leer(await pagarCuenta(alguien(), id, 1, '1.00'))).toEqual([PENDIENTE]);
  });

  it('pagó de más: pendiente antes y después de devolverle; anular la devolución no la quita', async () => {
    const id = await cancelada(async (r) => sinFuga(await pagar(alguien(), r), 200, 'abono'));
    expect(await facturas(id)).toEqual([PENDIENTE]);
    const d = devolucion();
    expect(leer(await devolver(jefa, id, d))).toEqual([PENDIENTE]);
    expect(leer(await anular(otraJefa, id, 'pagos', d.movimientoId))).toEqual([PENDIENTE]);
    expect(leer(await alguien()('GET', `${folioDe(id)}?factura=emitida`))).toEqual([PENDIENTE]);
  });
});
