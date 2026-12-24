import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Medio } from '../../src/modulos/folios/dominio/movimiento';
import {
  alguien,
  caja,
  conCaja,
  conteo,
  dicho,
  eventosDe,
  explicada,
  otraCaja,
  turnoDe,
} from './apoyo-caja';
import { s } from './apoyo-habitaciones';
import { cuenta, f, otra, pesos, saldos } from './apoyo-repartos';
import { hotel } from './apoyo-reservas';

/** La caja sobre la base real (#97): a cuál va cada pago, el arqueo y las carreras. */
type Cuenta = Awaited<ReturnType<typeof cuenta>>;
const TODO = 245_001n;
interface Opciones {
  readonly monto?: bigint;
  readonly visto?: bigint;
  readonly medio?: Medio;
  readonly desde?: typeof f;
}
async function pagar(
  quien: Solicitante,
  c: Cuenta,
  { monto = 100_000n, visto = TODO, medio = 'efectivo', desde = f }: Opciones = {},
) {
  const id = randomUUID() as string;
  const r = await desde.pagar.ejecutar(quien, {
    ...{ movimientoId: id, reservaId: c.id, medio, cuenta: 1 },
    ...{ monto: pesos(monto), saldoVisto: pesos(visto) },
  });
  expect(saldos(r)).toBe(`${visto - monto}.00`);
  return id;
}
const anular = (quien: Solicitante, c: Cuenta, movimientoId: string) =>
  f.anular.ejecutar(quien, c.id, { movimientoId, tipo: 'pago', motivo: 'no-recibido' }, true);
const cerrar = (
  quien: Solicitante,
  turnoId: string,
  contado = conteo(),
  diferencias: readonly ReturnType<typeof explicada>[] = [],
  supervisa = false,
  desde = caja,
) => desde.cerrar.ejecutar(quien, { turnoId, contado, diferencias }, supervisa);

describe('a qué caja va cada pago', () => {
  it('a la de quien lo recibe; sin caja abierta, a ninguna; el consumo, a ninguna', async () => {
    const c = await cuenta();
    const [ana, bea] = [await conCaja(), await conCaja()];
    const deAna = await pagar(ana.quien, c, { monto: 1n });
    const deBea = await pagar(bea.quien, c, { monto: 2n, visto: TODO - 1n });
    const deNadie = await pagar(await alguien(), c, { monto: 3n, visto: TODO - 3n });
    expect(await Promise.all([deAna, deBea, deNadie, c.agua].map(turnoDe))).toEqual([
      ...[ana.turnoId, bea.turnoId],
      ...[null, null],
    ]);
  });

  it('tener caja en otra sede no sirve en esta', async () => {
    const playa = await conCaja(0n, hotel.playa);
    const enCentro = { ...hotel.centro, cuentaId: playa.quien.cuentaId };
    expect(await turnoDe(await pagar(enCentro, await cuenta()))).toBeNull();
  });
});

describe('contar y cerrar', () => {
  it('base más efectivo, y cada medio aparte; lo anulado antes de cerrar no cuenta', async () => {
    const c = await cuenta();
    const { quien, turnoId } = await conCaja(50_000n);
    await pagar(quien, c);
    await pagar(quien, c, { monto: 20_000n, visto: 145_001n, medio: 'nequi' });
    const malo = await pagar(quien, c, { monto: 5_000n, visto: 125_001n, medio: 'tarjeta' });
    expect(saldos(await anular(quien, c, malo))).toBe('125001.00');
    const contado = conteo({ efectivo: 150_000n, nequi: 20_000n });
    expect(dicho(await cerrar(quien, turnoId, contado))).toBe('cerrada');
    // El mismo pedido otra vez, y otro distinto.
    expect(dicho(await cerrar(quien, turnoId, contado))).toBe('cerrada');
    expect(dicho(await cerrar(quien, turnoId))).toBe('caja.ya_cerrada');
    expect(await eventosDe(turnoId)).toEqual(['abierta', 'cerrada']);
  });

  it('si no cuadra lo dice, queda anotado y pide el motivo de cada diferencia', async () => {
    const c = await cuenta();
    const { quien, turnoId } = await conCaja(10_000n);
    await pagar(quien, c, { medio: 'nequi' });
    const contado = conteo({ efectivo: 4_000n, nequi: 101_000n });
    const FALLA = 'efectivo -6000.00, nequi 1000.00';
    expect(dicho(await cerrar(quien, turnoId, contado))).toBe(FALLA);
    const falta = explicada('efectivo', -6_000n, 'gasto-o-retiro');
    const sobra = explicada('nequi', 1_000n, 'otro-turno');
    expect(dicho(await cerrar(quien, turnoId, contado, [falta]))).toBe(FALLA);
    // Un pago más mientras contaba: lo que vio ya no es.
    await pagar(quien, c, { monto: 500n, visto: 145_001n });
    expect(dicho(await cerrar(quien, turnoId, contado, [falta, sobra]))).toBe(
      'efectivo -6500.00, nequi 1000.00',
    );
    const ahora = explicada('efectivo', -6_500n, 'gasto-o-retiro');
    const r = await cerrar(quien, turnoId, contado, [ahora, sobra]);
    expect(r.ok && r.valor.cerrada && r.valor.turno.cierre?.renglones).toMatchObject([
      { medio: 'efectivo', motivo: 'gasto-o-retiro' },
      { medio: 'tarjeta', motivo: null },
      { medio: 'nequi', motivo: 'otro-turno' },
      { medio: 'transferencia', motivo: null },
    ]);
    expect(await eventosDe(turnoId)).toEqual([
      ...['abierta', 'descuadrada', 'descuadrada', 'descuadrada', 'cerrada'],
    ]);
  });

  it('anular un pago de una caja cerrada no toca el cierre: se muestra al lado', async () => {
    const c = await cuenta();
    const { quien, turnoId } = await conCaja();
    const pago = await pagar(quien, c);
    expect(dicho(await cerrar(quien, turnoId, conteo({ efectivo: 100_000n })))).toBe('cerrada');
    const jefa = await conCaja();
    await anular(jefa.quien, c, pago);
    const r = await caja.consultar.turno(quien, turnoId, false);
    const renglon = r.ok ? r.valor.cierre?.renglones[0] : undefined;
    expect(renglon?.esperado.aTexto()).toBe('100000.00');
    expect(renglon?.anuladoDespues.aTexto()).toBe('-100000.00');
    expect(dicho(await cerrar(jefa.quien, jefa.turnoId))).toBe('cerrada');
  });

  it('la ajena solo la ve y la cierra quien supervisa', async () => {
    const { quien, turnoId } = await conCaja();
    const otraPersona = await alguien();
    expect(dicho(await cerrar(otraPersona, turnoId))).toBe('caja.no_encontrada');
    expect((await caja.consultar.turno(otraPersona, turnoId, false)).ok).toBe(false);
    expect(dicho(await cerrar(hotel.playa, turnoId, conteo(), [], true))).toBe(
      'caja.no_encontrada',
    );
    const r = await cerrar(otraPersona, turnoId, conteo(), [], true);
    expect(r.ok && r.valor.cerrada && r.valor.turno).toMatchObject({
      ...{ propia: false, cierre: { cerradaPor: { nombre: 'Alguien' } } },
    });
    expect((await caja.consultar.mia(quien)).abierta).toBeNull();
  });
});

describe('listar', () => {
  it('cada quien las suyas, de 30 en 30 y sin repetir ni saltar; quien supervisa, todas', async () => {
    const quien = await alguien();
    await s.admin.pool.query(
      `INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, abierto_en, base)
       SELECT $1, $2, gen_random_uuid(), $3, now() - interval '1 day', 0`,
      [hotel.empresaId, hotel.centro.acceso.sedeActivaId, quien.cuentaId],
    );
    const abierta = (await caja.consultar.mia(quien)).abierta!;
    expect(dicho(await cerrar(quien, abierta.id))).toBe('cerrada');
    // 35 cerradas a la misma hora: el desempate es el id.
    await s.admin.pool.query(
      `INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, abierto_en, base, cerrado_por, cerrado_en)
       SELECT $1, $2, gen_random_uuid(), $3, now() - interval '2 days', 0, $3, now()
         FROM generate_series(1, 35)`,
      [hotel.empresaId, hotel.centro.acceso.sedeActivaId, quien.cuentaId],
    );
    const pagina = (despuesDe: Parameters<typeof caja.consultar.turnos>[1]['despuesDe']) =>
      caja.consultar.turnos(quien, { estado: 'cerradas', despuesDe }, false);
    const una = await pagina(null);
    const dos = await pagina(una.siguiente);
    expect([una.turnos.length, dos.turnos.length, dos.siguiente]).toEqual([30, 6, null]);
    expect(new Set([...una.turnos, ...dos.turnos].map((t) => t.id)).size).toBe(36);
    const todas = await caja.consultar.turnos(
      ...[quien, { estado: 'abiertas', despuesDe: null } as const, true],
    );
    expect(todas.turnos.some((t) => !t.propia)).toBe(true);
    expect(todas.turnos.every((t) => t.cierre === null)).toBe(true);
  });
});

describe('a la vez', () => {
  it('abrir dos veces: una sola; con el mismo id, las dos responden bien', async () => {
    const quien = await alguien();
    const abrir = (desde: typeof caja, turnoId: string) =>
      desde.abrir.ejecutar(quien, { turnoId, base: pesos(0n) });
    const r = await Promise.all([abrir(caja, randomUUID()), abrir(otraCaja, randomUUID())]);
    expect(r.map((x) => (x.ok ? 'ok' : x.error.codigo)).sort()).toEqual(['caja.ya_abierta', 'ok']);
    const { id } = (await caja.consultar.mia(quien)).abierta!;
    expect((await Promise.all([abrir(caja, id), abrir(otraCaja, id)])).every((x) => x.ok)).toBe(
      true,
    );
  });

  it('cobrar mientras se cierra: lo cerrado siempre es lo que suma esa caja', async () => {
    for (let n = 0; n < 5; n += 1) {
      const c = await cuenta();
      const { quien, turnoId } = await conCaja();
      const aCobrar = pagar(quien, c, { desde: otra });
      const [cierre, pago] = await Promise.all([cerrar(quien, turnoId), aCobrar]);
      // Ganó el cierre y el pago quedó sin caja, o ganó el pago y el conteo no cuadró.
      expect([dicho(cierre), await turnoDe(pago)]).toEqual(
        dicho(cierre) === 'cerrada' ? ['cerrada', null] : ['efectivo -100000.00', turnoId],
      );
    }
  });

  it('dos la cierran con conteos distintos: queda uno', async () => {
    const { quien, turnoId } = await conCaja(1_000n);
    const jefa = await alguien();
    const r = await Promise.all([
      cerrar(quien, turnoId, conteo({ efectivo: 1_000n })),
      cerrar(
        ...([jefa, turnoId, conteo(), [explicada('efectivo', -1_000n)], true, otraCaja] as const),
      ),
    ]);
    expect(r.map(dicho).sort()).toEqual(['caja.ya_cerrada', 'cerrada']);
  });
});
