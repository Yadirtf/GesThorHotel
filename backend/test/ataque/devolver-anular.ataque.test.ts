import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras, anular, inversoDe, quitarAdministradoras } from './apoyo-anular';
import { AUDITORIA, conHoy, movimientosDe, registroEnBase } from './apoyo-auditoria';
import { condiciones } from './apoyo-cambios';
import {
  aFavor,
  CAMBIO,
  devolucion,
  devolver,
  devueltas,
  EN_USO,
  niega,
  sinFuga,
} from './apoyo-devolver';
import { limpiarFolios, pagar, pago, saldoDe, sinAnotar, turnos } from './apoyo-folios';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import { cuadra } from './apoyo-repartos';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Anular una devolución (#236): quién, una sola vez, y lo que queda en la actividad de las dos cosas. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let jefas: Empleado[];
let tipoId: string;
const alguien = turnos(() => personal);
/** Unas devuelven y otras anulan: nadie anula lo que pasó por su propia caja (#97). */
const quienDevuelve = turnos(() => jefas.slice(0, 2));
const jefa = turnos(() => jefas.slice(2));

usarIpsDesde(26112);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId } = await enVenta(dueno, 14));
  personal = await recepcionistas(6);
  jefas = await administradoras(8);
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

/** Todo lo que había a favor, ya devuelto por Nequi. */
async function devuelta(llamar = quienDevuelve()) {
  const c = await aFavor(alguien(), tipoId);
  const uno = devolucion({ medio: 'nequi' });
  const r = await devolver(llamar, c.id, uno);
  sinFuga(r, 200, 'devolver');
  expect(r.json?.saldo).toBe('0.00');
  return { ...c, uno, mov: uno.movimientoId };
}

describe('quién y cuántas veces', () => {
  it('recepción no, ni como consumo ni la suya; el administrador sí, una vez', async () => {
    const { id, uno, mov } = await devuelta();
    await sinAnotar(async () => {
      for (const { llamar } of personal)
        sinFuga(await anular(llamar, id, 'pagos', mov), 403, 'recepción');
      for (const llamar of [personal[0]!.llamar, jefa()])
        niega(await anular(llamar, id, 'consumos', mov), 404, 'folio.movimiento_no_encontrado');
      for (const motivo of ['', 'otro', 'devolucion', null])
        sinFuga(await anular(jefa(), id, 'pagos', mov, { motivo }), 400, String(motivo));
    });
    const r = await anular(jefa(), id, 'pagos', mov);
    sinFuga(r, 200, 'anular');
    cuadra(r);
    expect(r.json?.saldo).toBe('-192000.00');
    const inverso = inversoDe(r, mov);
    await sinAnotar(async () => {
      sinFuga(await anular(jefa(), id, 'pagos', mov), 200, 'repetida');
      const otro = { motivo: 'otra-cuenta' };
      niega(await anular(jefa(), id, 'pagos', mov, otro), 409, 'folio.ya_anulado');
      niega(await anular(jefa(), id, 'pagos', inverso), 409, 'folio.es_anulacion');
      // Reenviar la anulada no saca dinero otra vez: responde la cuenta como está.
      expect((await devolver(jefa(), id, uno)).json?.saldo).toBe('-192000.00');
      // La anulación de una devolución tiene la forma de un pago: con su id no pasa por uno.
      const abono = { movimientoId: inverso, medio: 'nequi', monto: '192000.00' };
      niega(await pagar(alguien(), id, pago({ ...abono, saldoVisto: '192000.00' })), 409, EN_USO);
      niega(await devolver(jefa(), id, { ...uno, movimientoId: inverso }), 409, EN_USO);
    });
    expect(await devueltas(id)).toEqual([1, 1, 1, 1]);
    // Anulada, se puede volver a devolver, y solo una vez.
    sinFuga(await devolver(jefa(), id), 200, 'la correcta');
    niega(await devolver(jefa(), id), 409, CAMBIO);
    expect(await saldoDe(alguien(), id)).toBe('0.00');
  });

  it('desde otra reserva, con su id: no está', async () => {
    const [a, b] = [await devuelta(), await devuelta()];
    await sinAnotar(async () =>
      niega(await anular(jefa(), a.id, 'pagos', b.mov), 404, 'folio.movimiento_no_encontrado'),
    );
  });

  it('diez a la vez, y con otra devolución en medio: una anulación y nunca sale dos veces de más', async () => {
    for (let i = 0; i < 4; i += 1) {
      const { id, mov } = await devuelta();
      const [d, ...rs] = await Promise.all([
        devolver(jefa(), id),
        ...Array.from({ length: 10 }, () =>
          esperar(i % 2 ? 12 : 0).then(() => anular(jefa(), id, 'pagos', mov)),
        ),
      ]);
      expect(estados(rs)).toEqual({ 200: 10 });
      if (d.estado !== 200) niega(d, 409, CAMBIO);
      const n = d.estado === 200 ? 2 : 1;
      expect(await devueltas(id)).toEqual([n, 1, n, 1]);
      expect(await saldoDe(alguien(), id)).toBe(n === 2 ? '0.00' : '-192000.00');
    }
  });

  it('anular el pago y la devolución, en cualquier orden: queda debiendo solo el cobro por cancelar', async () => {
    for (const alReves of [false, true]) {
      const { id, mov, abono } = await devuelta();
      const orden = alReves ? [abono.movimientoId, mov] : [mov, abono.movimientoId];
      for (const cual of orden) sinFuga(await anular(jefa(), id, 'pagos', cual), 200, 'anular');
      expect(await saldoDe(alguien(), id)).toBe('48000.00');
      niega(await devolver(jefa(), id), 409, CAMBIO);
    }
  });
});

it('la actividad dice quién, cuánto, cómo y de qué cuenta, exacto; la ve el dueño y nadie más', async () => {
  const [devolvio, quien] = [jefas[1]!, jefas[0]!];
  const { id, mov } = await devuelta(devolvio.llamar);
  const r = await anular(quien.llamar, id, 'pagos', mov, { motivo: 'medio-equivocado' });
  sinFuga(r, 200, 'anular');
  const eventos = await consultar<{ carga: Record<string, unknown> }>(
    `SELECT carga FROM plataforma.outbox
      WHERE tipo LIKE 'folios.devolucion-%' AND carga->>'reservaId' = $1 ORDER BY tipo`,
    [id],
  );
  const comun = {
    ...{ reservaId: id, numero: expect.any(Number) as number, huespedId: null },
    ...{ pago: '192000.00', medio: 'nequi', cuenta: 1 },
  };
  const motivoAnulacion = 'medio-equivocado';
  expect(eventos.map((e) => e.carga)).toEqual([
    {
      ...{ ...comun, movimientoId: inversoDe(r, mov), anulaId: mov, motivoAnulacion },
      saldo: '-192000.00',
    },
    { ...comun, movimientoId: mov, saldo: '0.00' },
  ]);
  const enBase = (await registroEnBase(hotelA.empresaId, 'folios.devolucion-%')).filter((e) =>
    e.todo.includes(id),
  );
  expect(enBase.map((e) => e.tipo)).toEqual([
    'folios.devolucion-registrada',
    'folios.devolucion-anulada',
  ]);
  expect(enBase[0]!.todo).toContain(devolvio.cuentaId);
  expect(enBase[1]!.todo).toContain(quien.cuentaId);
  const vista = await (await como('dueno'))('GET', conHoy());
  expect(vista.estado).toBe(200);
  const propios = movimientosDe(vista)
    .filter((e) => e.tipo.startsWith('folios.devolucion-'))
    .slice(0, 2);
  expect(propios.map((e) => [e.tipo, e.autor?.miembroId])).toEqual([
    ['folios.devolucion-anulada', quien.miembroId],
    ['folios.devolucion-registrada', devolvio.miembroId],
  ]);
  const detalle = (i: number) => (propios[i]!.detalle as unknown as { cambios: object }).cambios;
  const cambio = (campo: string, antes: string | null, despues: string | null) => ({
    ...{ campo, de: null, antes, despues },
  });
  expect([detalle(0), detalle(1)]).toEqual([
    [
      cambio('pago', '192000.00', null),
      cambio('medio', 'nequi', null),
      cambio('motivoAnulacion', null, 'medio-equivocado'),
    ],
    [cambio('pago', null, '192000.00'), cambio('medio', null, 'nequi')],
  ]);
  for (const llamar of [quien.llamar, alguien()])
    expect((await llamar('GET', AUDITORIA)).estado).toBe(403);
});

it('nada de esto dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|movimientos_folio/));
