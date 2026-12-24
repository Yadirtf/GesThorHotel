import { randomUUID } from 'node:crypto';
import { Dinero, type Resultado } from '@gesthor/dominio';
import { beforeAll, describe, expect, it } from 'vitest';
import { AnularMovimiento } from '../../src/modulos/folios/aplicacion/anular-movimiento';
import { CargarConsumo } from '../../src/modulos/folios/aplicacion/cargar-consumo';
import { RegistrarPago } from '../../src/modulos/folios/aplicacion/registrar-pago';
import type { VistaFolio } from '../../src/modulos/folios/aplicacion/vista-folio';
import type { MotivoAnulacion } from '../../src/modulos/folios/dominio/movimiento';
import type { ErrorFolio } from '../../src/modulos/folios/dominio/errores-folio';
import { RepositorioFoliosPg } from '../../src/modulos/folios/infraestructura/repositorio-folios-pg';
import { cuentaDeReservaPg } from '../../src/modulos/reservas/infraestructura/cuenta-de-reserva-pg';
import { conCajaAbierta } from './apoyo-caja-abierta';
import { codigo, s } from './apoyo-habitaciones';
import { crear, hotel, otroEjecutor, pedido, tipoCon } from './apoyo-reservas';

/** Anular sobre la base real (#87): una sola vez aunque se pida a la vez, y siempre igual al original. */
const reloj = { ahora: () => new Date() };
const instancia = () => {
  const repositorio = new RepositorioFoliosPg(otroEjecutor(), cuentaDeReservaPg);
  return {
    cargar: new CargarConsumo(repositorio, reloj),
    pagar: new RegistrarPago(repositorio, reloj),
    anular: new AnularMovimiento(repositorio, reloj, randomUUID),
  };
};
const [f, otra] = [instancia(), instancia()];
const como = (r: Resultado<VistaFolio, ErrorFolio>) =>
  r.ok ? r.valor.totales.saldo.aTexto() : r.error.codigo;
const pesos = (n: bigint) => Dinero.dePesos(n);
/** Dos noches de $ 120.000, un agua de $ 5.000 y $ 100.000 en efectivo: faltan $ 145.000. */
async function cuenta(en = hotel.centro) {
  await conCajaAbierta(en);
  const { tipoId } = await tipoCon(1, en);
  const p = pedido(tipoId, 0, 2);
  expect(codigo(await crear.ejecutar(en, p))).toBe('ok');
  const agua = {
    ...{ movimientoId: randomUUID() as string, reservaId: p.reservaId, concepto: 'Agua' },
    monto: pesos(5_000n),
  };
  const pago = {
    ...{ movimientoId: randomUUID() as string, reservaId: p.reservaId, medio: 'efectivo' as const },
    ...{ monto: pesos(100_000n), saldoVisto: pesos(245_000n), cuenta: 1 },
  };
  await f.cargar.ejecutar(en, agua, false);
  expect(como(await f.pagar.ejecutar(en, pago))).toBe('145000.00');
  return { id: p.reservaId, agua, pago };
}
const anular = (
  { id, pago }: Awaited<ReturnType<typeof cuenta>>,
  motivo: MotivoAnulacion = 'repetido',
  desde = f,
) =>
  desde.anular.ejecutar(
    hotel.centro,
    id,
    { movimientoId: pago.movimientoId, tipo: 'pago', motivo },
    { autoriza: true, tambienPropios: true },
  );
const guardados = async (reservaId: string) => {
  const { rows } = await s.admin.pool.query<{ filas: number; eventos: number }>(
    `SELECT (SELECT count(*)::int FROM movimientos_folio WHERE reserva_id = $1) AS filas,
            (SELECT count(*)::int FROM plataforma.outbox
              WHERE tipo LIKE 'folios.%-anulado' AND carga ->> 'reservaId' = $1::text) AS eventos`,
    [reservaId],
  );
  return rows[0];
};

describe('a la vez', () => {
  it('seis veces el mismo pedido: un renglón y un evento', async () => {
    const c = await cuenta();
    const r = await Promise.all([f, otra, f, otra, f, otra].map((i) => anular(c, 'repetido', i)));
    expect(new Set(r.map(como))).toEqual(new Set(['245000.00']));
    expect(await guardados(c.id)).toEqual({ filas: 3, eventos: 1 });
  });

  it('dos motivos distintos: gana uno', async () => {
    const c = await cuenta();
    const r = await Promise.all([anular(c), anular(c, 'otra-cuenta', otra)]);
    expect(r.map(como).sort()).toEqual(['245000.00', 'folio.ya_anulado']);
    expect(await guardados(c.id)).toEqual({ filas: 3, eventos: 1 });
  });

  it('un pago que vio el saldo de antes no entra después de anular', async () => {
    const c = await cuenta();
    await anular(c);
    const viejo = { ...c.pago, movimientoId: randomUUID() as string, saldoVisto: pesos(145_000n) };
    expect(como(await otra.pagar.ejecutar(hotel.centro, viejo))).toBe('folio.saldo_cambio');
  });

  it('un consumo anulado y vuelto a enviar no revive', async () => {
    const c = await cuenta();
    const pedido = {
      movimientoId: c.agua.movimientoId,
      tipo: 'consumo',
      motivo: 'repetido',
    } as const;
    expect(
      como(
        await f.anular.ejecutar(hotel.centro, c.id, pedido, {
          autoriza: true,
          tambienPropios: true,
        }),
      ),
    ).toBe('140000.00');
    expect(como(await otra.cargar.ejecutar(hotel.centro, c.agua, false))).toBe('140000.00');
  });
});

it('desde otra sede no existe', async () => {
  const c = await cuenta();
  const pedido = { movimientoId: c.pago.movimientoId, tipo: 'pago', motivo: 'repetido' } as const;
  const r = await f.anular.ejecutar(hotel.playa, c.id, pedido, {
    autoriza: true,
    tambienPropios: true,
  });
  expect(como(r)).toBe('folio.reserva_no_encontrada');
});

describe('la base solo acepta el inverso exacto', () => {
  let c: Awaited<ReturnType<typeof cuenta>>;
  let ajena: Awaited<ReturnType<typeof cuenta>>;
  beforeAll(async () => {
    [c, ajena] = [await cuenta(), await cuenta()];
  });
  const insertar = (cambios: Record<string, unknown> = {}) => {
    const fila = {
      ...{ reserva: c.id, tipo: 'pago', monto: '-100000', concepto: null, medio: 'efectivo' },
      ...{ anula: c.pago.movimientoId, motivo: 'repetido', ...cambios },
    };
    return s.admin.pool.query(
      `INSERT INTO movimientos_folio
         (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio, anula_id, motivo)
       SELECT empresa_id, sede_id, gen_random_uuid(), id, $2, $3, $4, $5, $6, $7
         FROM reservas WHERE id = $1`,
      Object.values(fila),
    );
  };

  it.each([
    ['a medias', { monto: '-50000' }],
    ['en positivo', { monto: '100000' }],
    ['por otro medio', { medio: 'nequi' }],
    ['de otro tipo', { tipo: 'consumo', concepto: 'Agua', medio: null }],
    ['sin motivo', { motivo: null }],
    ['con un motivo inventado', { motivo: 'porque sí' }],
    ['en contra de nada', { anula: null }],
    [
      'un consumo negativo suelto',
      { tipo: 'consumo', concepto: 'Agua', medio: null, anula: null, motivo: null },
    ],
    ['con motivo y sin original', { monto: '100000', anula: null }],
    ['NaN', { monto: 'NaN' }],
  ])('%s: no', async (_, cambios) => {
    await expect(insertar(cambios)).rejects.toMatchObject({ code: '23514' });
  });

  it('el de otra reserva, o un consumo con el motivo de los pagos: no', async () => {
    await expect(insertar({ anula: ajena.pago.movimientoId })).rejects.toMatchObject({
      code: '23514',
    });
    await expect(
      insertar({
        ...{ tipo: 'consumo', concepto: 'Agua', medio: null, monto: '-5000' },
        ...{ anula: c.agua.movimientoId, motivo: 'medio-equivocado' },
      }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('el exacto sí, una vez, y no se anula a sí mismo', async () => {
    await insertar();
    await expect(insertar()).rejects.toMatchObject({ code: '23505' });
    const { rows } = await s.admin.pool.query<{ id: string }>(
      'SELECT id FROM movimientos_folio WHERE anula_id = $1',
      [c.pago.movimientoId],
    );
    await expect(insertar({ anula: rows[0]?.id, monto: '100000' })).rejects.toMatchObject({
      code: '23514',
    });
  });
});
