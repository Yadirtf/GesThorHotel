import { randomUUID } from 'node:crypto';
import { Dinero, type Resultado } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { CargarConsumo } from '../../src/modulos/folios/aplicacion/cargar-consumo';
import { ConsultarFolio } from '../../src/modulos/folios/aplicacion/consultar-folio';
import { RegistrarPago } from '../../src/modulos/folios/aplicacion/registrar-pago';
import type { VistaFolio } from '../../src/modulos/folios/aplicacion/vista-folio';
import type { ErrorFolio } from '../../src/modulos/folios/dominio/errores-folio';
import { foliosPg } from './apoyo-folios';
import { conCajaAbierta } from './apoyo-caja-abierta';
import { codigo, hotelNuevo, s } from './apoyo-habitaciones';
import { cancelar, crear, dia, hotel, otroEjecutor, pedido, tipoCon } from './apoyo-reservas';

/** La cuenta sobre la base real (#86): saldo, reintentos, carreras y lo que la base no deja tocar. */
const reloj = { ahora: () => new Date() };
const instancia = () => {
  const repositorio = foliosPg(otroEjecutor());
  return {
    consultar: new ConsultarFolio(repositorio, reloj),
    cargar: new CargarConsumo(repositorio, reloj),
    pagar: new RegistrarPago(repositorio, reloj),
  };
};
/** Cada una con sus turnos en memoria, como dos procesos de la API. */
const [f, otra] = [instancia(), instancia()];
const como = (r: Resultado<VistaFolio, ErrorFolio>) =>
  r.ok ? r.valor.totales.saldo.aTexto() : r.error.codigo;
const pesos = (n: bigint) => Dinero.dePesos(n);
const pago = (reservaId: string, monto: bigint, saldoVisto = 240_000n) => ({
  ...{ movimientoId: randomUUID() as string, reservaId, medio: 'efectivo' as const },
  ...{ monto: pesos(monto), saldoVisto: pesos(saldoVisto), cuenta: 1 },
});
const consumo = (reservaId: string) => ({
  ...{ movimientoId: randomUUID() as string, reservaId, concepto: '2 gaseosas' },
  monto: pesos(12_000n),
});
/** Dos noches de $ 120.000. */
async function vender(desde = 0, en: Solicitante = hotel.centro) {
  await conCajaAbierta(en);
  const { tipoId } = await tipoCon(1, en);
  const p = pedido(tipoId, desde, desde + 2);
  expect(codigo(await crear.ejecutar(en, p))).toBe('ok');
  return p.reservaId;
}
const saldo = async (reservaId: string, en: Solicitante = hotel.centro) =>
  como(await f.consultar.ejecutar(en, reservaId, false));
const porElHotel = (reservaId: string) =>
  cancelar.ejecutar(hotel.centro, { reservaId, motivo: 'hotel', penalidadVista: '0.00' });
const guardados = async (reservaId: string) => {
  const { rows } = await s.admin.pool.query<{ filas: number; eventos: number }>(
    `SELECT (SELECT count(*)::int FROM movimientos_folio WHERE reserva_id = $1) AS filas,
            (SELECT count(*)::int FROM plataforma.outbox
              WHERE tipo LIKE 'folios.%' AND carga ->> 'reservaId' = $1::text) AS eventos`,
    [reservaId],
  );
  return rows[0];
};

describe('la cuenta de una reserva', () => {
  it('sale de las noches vendidas y de lo anotado, con la hora de la base', async () => {
    const id = await vender();
    expect(await saldo(id)).toBe('240000.00');
    expect(como(await f.cargar.ejecutar(hotel.centro, consumo(id), false))).toBe('252000.00');
    const r = await f.pagar.ejecutar(hotel.centro, pago(id, 100_000n, 252_000n));
    expect(como(r)).toBe('152000.00');
    const leida = await f.consultar.ejecutar(hotel.centro, id, false);
    expect(leida).toEqual(r);
    const hora = leida.ok ? leida.valor.movimientos[0]?.registradoEn : undefined;
    expect(Math.abs(Date.now() - (hora?.getTime() ?? 0))).toBeLessThan(60_000);
    expect(await guardados(id)).toEqual({ filas: 2, eventos: 2 });
  });

  it('cada movimiento guarda quién lo anotó, y la API no lo puede escribir (#110)', async () => {
    const reservaId = await vender();
    await f.cargar.ejecutar(hotel.centro, consumo(reservaId), false);
    const { rows } = await s.admin.pool.query(
      'SELECT registrado_por FROM movimientos_folio WHERE reserva_id = $1',
      [reservaId],
    );
    expect(rows).toEqual([{ registrado_por: hotel.centro.cuentaId }]);
    const { rows: permisos } = await s.admin.pool.query(
      "SELECT has_column_privilege('gesthor_app', 'movimientos_folio', 'registrado_por', 'INSERT, UPDATE') AS puede",
    );
    expect(permisos).toEqual([{ puede: false }]);
  });

  it('quitar una noche ya pagada deja saldo a favor', async () => {
    const id = await vender(5);
    await f.pagar.ejecutar(hotel.centro, pago(id, 240_000n));
    const c = await s.admin.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('DELETE FROM noches_reserva WHERE reserva_id = $1 AND fecha = $2', [
        id,
        dia(6),
      ]);
      await c.query('UPDATE estadias SET salida = $2 WHERE reserva_id = $1', [id, dia(6)]);
      await c.query('COMMIT');
    } finally {
      c.release();
    }
    expect(await saldo(id)).toBe('-120000.00');
  });

  it('cancelada cobra lo anotado, y nunca más del 20 %', async () => {
    const id = await vender();
    expect(codigo(await porElHotel(id))).toBe('ok');
    expect(await saldo(id)).toBe('0.00');
    await s.admin.pool.query(
      "UPDATE cancelaciones SET motivo = 'huesped', penalidad = 200000 WHERE reserva_id = $1",
      [id],
    );
    expect(await saldo(id)).toBe('48000.00');
  });

  it('desde otra sede u otro hotel no existe', async () => {
    const id = await vender();
    const ajeno = await hotelNuevo();
    for (const en of [hotel.playa, ajeno.centro]) {
      expect(await saldo(id, en)).toBe('folio.reserva_no_encontrada');
      const r = await f.pagar.ejecutar(en, pago(id, 1n));
      expect(como(r)).toBe('folio.reserva_no_encontrada');
    }
    expect(await guardados(id)).toEqual({ filas: 0, eventos: 0 });
  });

  it('un id usado en otra sede de la empresa no sirve aquí', async () => {
    const [aqui, alla] = [await vender(), await vender(0, hotel.playa)];
    const uno = pago(aqui, 1_000n);
    expect(como(await f.pagar.ejecutar(hotel.centro, uno))).toBe('239000.00');
    const r = await f.pagar.ejecutar(hotel.playa, { ...uno, reservaId: alla });
    expect(como(r)).toBe('folio.id_en_uso');
    expect(await guardados(alla)).toEqual({ filas: 0, eventos: 0 });
  });
});

describe('a la vez', () => {
  it('el mismo pago enviado seis veces se anota una', async () => {
    const id = await vender();
    const uno = pago(id, 240_000n);
    const todos = await Promise.all(
      [f, otra, f, otra, f, otra].map((i) => i.pagar.ejecutar(hotel.centro, uno)),
    );
    expect(new Set(todos.map(como))).toEqual(new Set(['0.00']));
    expect(await guardados(id)).toEqual({ filas: 1, eventos: 1 });
  });

  it('dos pagos distintos sobre el mismo saldo: entra uno', async () => {
    const id = await vender();
    const r = await Promise.all(
      [f, otra].map((i) => i.pagar.ejecutar(hotel.centro, pago(id, 240_000n))),
    );
    expect(r.map(como).sort()).toEqual(['0.00', 'folio.saldo_cambio']);
  });

  it('un consumo y una cancelación se ordenan', async () => {
    for (let n = 0; n < 4; n += 1) {
      const id = await vender();
      const [c, k] = await Promise.all([
        f.cargar.ejecutar(hotel.centro, consumo(id), false),
        porElHotel(id),
      ]);
      expect(codigo(k)).toBe('ok');
      expect(['252000.00', 'folio.no_admite_consumos']).toContain(como(c));
      expect((await guardados(id))?.filas).toBe(c.ok ? 1 : 0);
    }
  });
});

describe('la base no deja', () => {
  it.each([
    `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, medio, registrado_en)
     SELECT empresa_id, sede_id, id, id, 'pago', 1, 'efectivo', now() FROM reservas LIMIT 1`,
    'UPDATE movimientos_folio SET monto = 1',
    'DELETE FROM movimientos_folio',
  ])('que la API haga %s', async (consulta) => {
    await expect(s.app.pool.query(consulta)).rejects.toMatchObject({ code: '42501' });
  });

  it('un movimiento sin sentido', async () => {
    const id = await vender();
    for (const [tipo, monto, concepto, medio] of [
      ['pago', '0', null, 'efectivo'],
      ['pago', '-1.50', null, 'efectivo'],
      ['pago', '1.50', null, 'efectivo'],
      ['pago', '1000', null, 'cheque'],
      ['pago', '1000', 'Agua', 'efectivo'],
      ['pago', '1000', null, null],
      ['consumo', '1000', null, null],
      ['consumo', '-1000', 'Agua', null],
      ['consumo', '100000001', 'Agua', null],
      ['consumo', '1000', 'A', null],
    ]) {
      await expect(
        s.admin.pool.query(
          `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio)
           SELECT empresa_id, sede_id, gen_random_uuid(), id, $2, $3, $4, $5 FROM reservas WHERE id = $1`,
          [id, tipo, monto, concepto, medio],
        ),
        [tipo, monto, concepto, medio].join(),
      ).rejects.toMatchObject({ code: '23514' });
    }
  });
});
