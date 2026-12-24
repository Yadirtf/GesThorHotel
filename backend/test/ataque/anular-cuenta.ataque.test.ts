import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  administradoras,
  anulaciones,
  anular,
  conMovimientos,
  inversoDe,
  niega,
  quitarAdministradoras,
  sinFuga,
} from './apoyo-anular';
import { AUDITORIA, conHoy, movimientosDe, registroEnBase } from './apoyo-auditoria';
import { cancelar, condiciones, correr } from './apoyo-cambios';
import {
  anotados,
  cargar,
  consumo,
  desdeHoy,
  limpiarFolios,
  pagar,
  pago,
  rellenarFolio,
  saldoDe,
  sinAnotar,
  turnos,
  ver,
} from './apoyo-folios';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Qué queda en la cuenta y en la actividad al anular (#87): exacto, una vez, y sin lo que escribió una persona. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let jefa: Empleado;
let tipoId: string;
const alguien = turnos(() => personal);

usarIpsDesde(5376);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId } = await enVenta(dueno, 12));
  personal = await recepcionistas(4);
  jefa = (await administradoras(1))[0]!;
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

describe('reenviar', () => {
  it('un consumo o un pago anulado no revive; con id nuevo se anota y se anula aparte', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const m = await conMovimientos(alguien(), id);
    sinFuga(await anular(jefa.llamar, id, 'consumos', m.consumos), 200, 'consumo');
    sinFuga(await anular(jefa.llamar, id, 'pagos', m.pagos), 200, 'pago');
    await sinAnotar(async () => {
      expect((await cargar(alguien(), id, m.agua)).json?.saldo).toBe('240000.00');
      expect((await pagar(alguien(), id, m.efectivo)).json?.saldo).toBe('240000.00');
      const otro = { ...m.agua, monto: '9000.00' };
      niega(await cargar(alguien(), id, otro), 409, 'folio.id_en_uso');
      for (const tipo of ['consumos', 'pagos'] as const) {
        sinFuga(await anular(jefa.llamar, id, tipo, m[tipo]), 200, 'repetido');
        const cuerpo = { motivo: 'otra-cuenta' };
        niega(await anular(jefa.llamar, id, tipo, m[tipo], cuerpo), 409, 'folio.ya_anulado');
      }
    });
    const bien = consumo();
    expect((await cargar(alguien(), id, bien)).json?.saldo).toBe('245000.00');
    const r = await anular(alguien(), id, 'consumos', bien.movimientoId);
    expect(r.json?.saldo).toBe('240000.00');
    expect(await anulaciones(id)).toEqual([3, 3]);
  });
});

describe('cuentas al límite', () => {
  it('llena de consumos y de pagos: se anula, y anular no abre un cupo de más', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const m = await conMovimientos(alguien(), id);
    await rellenarFolio(id, 'consumo', 399);
    await rellenarFolio(id, 'pago', 99);
    niega(await cargar(alguien(), id), 409, 'folio.lleno');
    sinFuga(await anular(alguien(), id, 'consumos', m.consumos), 200, 'consumo');
    sinFuga(await anular(jefa.llamar, id, 'pagos', m.pagos), 200, 'pago');
    const saldoVisto = await saldoDe(alguien(), id);
    expect(saldoVisto).toBe('240300.00');
    niega(await cargar(alguien(), id), 409, 'folio.lleno');
    const abono = pago({ monto: '1.00', saldoVisto });
    niega(await pagar(alguien(), id, abono), 409, 'folio.lleno');
    expect(await anotados(id)).toHaveLength(502);
  });

  it('una que terminó o se canceló: se anula y la cuenta cuadra; quien pagó de más queda a favor', async () => {
    const pasada = await desdeHoy(alguien(), tipoId);
    const p = await conMovimientos(alguien(), pasada);
    await correr(pasada, -90, -88);
    niega(
      await anular(alguien(), pasada, 'consumos', p.consumos),
      403,
      'folio.anular_pide_autorizacion',
    );
    const r = await anular(jefa.llamar, pasada, 'consumos', p.consumos);
    sinFuga(r, 200, 'terminada');
    expect(r.json).toMatchObject({ saldo: '140000.00', admiteConsumos: false });

    const cancelada = await desdeHoy(alguien(), tipoId);
    const c = await conMovimientos(alguien(), cancelada);
    sinFuga(await cancelar(jefa.llamar, cancelada, '48000.00'), 200, 'cancelar');
    const antes = await anular(jefa.llamar, cancelada, 'consumos', c.consumos);
    expect(antes.json?.saldo).toBe('-52000.00');
    const despues = await anular(jefa.llamar, cancelada, 'pagos', c.pagos);
    expect(despues.json).toMatchObject({ saldo: '48000.00', noches: [] });
  });
});

describe('la actividad', () => {
  it('guarda quién, cuánto y por qué, sin el concepto; el dueño lo ve y nadie más', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const agua = consumo({ concepto: 'Minibar de Zenobia 1144', monto: '7000.00' });
    sinFuga(await cargar(alguien(), id, agua), 200, 'cargar');
    const abono = pago({ monto: '1000.00', saldoVisto: '247000.00', medio: 'nequi' });
    sinFuga(await pagar(alguien(), id, abono), 200, 'pagar');
    const uno = await anular(jefa.llamar, id, 'consumos', agua.movimientoId, {
      motivo: 'no-recibido',
    });
    const dos = await anular(jefa.llamar, id, 'pagos', abono.movimientoId, {
      motivo: 'medio-equivocado',
    });
    const cargas = await consultar<{ tipo: string; carga: Record<string, unknown> }>(
      `SELECT tipo, carga FROM plataforma.outbox
        WHERE tipo LIKE 'folios.%-anulado' AND carga->>'reservaId' = $1 ORDER BY tipo`,
      [id],
    );
    const comun = { reservaId: id, numero: expect.any(Number) as number, huespedId: null };
    expect(cargas.map((e) => e.carga)).toEqual([
      {
        ...comun,
        ...{ movimientoId: inversoDe(uno, agua.movimientoId), anulaId: agua.movimientoId },
        ...{ consumo: '7000.00', motivoAnulacion: 'no-recibido', cuenta: 1, saldo: '239000.00' },
      },
      {
        ...comun,
        ...{ movimientoId: inversoDe(dos, abono.movimientoId), anulaId: abono.movimientoId },
        ...{ pago: '1000.00', medio: 'nequi', motivoAnulacion: 'medio-equivocado' },
        ...{ cuenta: 1, saldo: '240000.00' },
      },
    ]);
    const enBase = (await registroEnBase(hotelA.empresaId, 'folios.%-anulado')).filter((e) =>
      e.todo.includes(id),
    );
    expect(enBase).toHaveLength(2);
    for (const { todo } of enBase) {
      expect(todo).toContain(jefa.cuentaId);
      expect(todo).not.toMatch(/Zenobia|Minibar|1144|concepto/);
    }
    const r = await (await como('dueno'))('GET', conHoy());
    sinFuga(r, 200, 'actividad');
    const propios = movimientosDe(r)
      .filter((e) => e.tipo.endsWith('-anulado'))
      .slice(0, 2);
    expect(propios.map((e) => [e.tipo, e.autor?.miembroId])).toEqual([
      ['folios.pago-anulado', jefa.miembroId],
      ['folios.consumo-anulado', jefa.miembroId],
    ]);
    expect(r.texto).not.toMatch(/Zenobia|Minibar/);
    for (const llamar of [jefa.llamar, alguien()])
      expect((await llamar('GET', AUDITORIA)).estado).toBe(403);
    expect((await ver(alguien(), id)).json?.saldo).toBe('240000.00');
  });
});

it('nada de esto dejó errores del servidor ni conceptos en el registro', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|movimientos_folio|Zenobia/));
