import { sumarDias } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { cuentaDe, foliosEnMemoria, HOY, pesos, RESERVA } from './folios-en-memoria';
import { quien as recepcion, uuid } from '../reservas/reservas-en-memoria';

const contextoSolicitante = (supervisa = false): typeof recepcion => ({
  ...recepcion,
  acceso: { ...recepcion.acceso, permisos: supervisa ? ['reservas.deshacer_llegada'] : [] },
});
const SALIDA = uuid(8201);
const sale = (dias: number) => {
  const entrada = sumarDias(HOY, dias - 3);
  return cuentaDe(entrada, { primeraNoche: entrada });
};

/** Sale hoy, con el check-in hecho y las tres noches por pagar. */
function armar(cuenta = sale(0)) {
  const m = foliosEnMemoria(cuenta);
  const quien = contextoSolicitante();
  const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
    r.ok ? 'ok' : (r.error?.codigo ?? '');
  let ids = 8300;
  return {
    ...m,
    pago: async (monto: bigint, falta = monto) =>
      codigo(
        await m.pagar.ejecutar(quien, {
          ...{ movimientoId: uuid((ids += 1)), reservaId: RESERVA, medio: 'efectivo', cuenta: 1 },
          ...{ monto: pesos(monto), saldoVisto: pesos(falta) },
        }),
      ),
    consumo: async () =>
      codigo(
        await m.cargar.ejecutar(
          quien,
          {
            ...{ movimientoId: uuid((ids += 1)), reservaId: RESERVA },
            ...{ concepto: 'Agua', monto: pesos(5_000n) },
          },
          false,
        ),
      ),
    salir: async (salidaId = SALIDA, conPin = false) =>
      codigo(await m.cerrar.ejecutar(quien, { reservaId: RESERVA, salidaId }, conPin)),
    volver: async (supervisa = false, salidaId = SALIDA) =>
      codigo(
        await m.reabrir.ejecutar(contextoSolicitante(supervisa), {
          ...{ reservaId: RESERVA, salidaId, motivo: 'reserva-equivocada' as const },
        }),
      ),
  };
}
const pagada = async () => {
  const m = armar();
  expect(await m.pago(540_000n)).toBe('ok');
  return m;
};

/** El check-out (#102): la cuenta en cero, y desde ahí los cargos no cambian. */
describe('hacer el check-out', () => {
  it('con la cuenta en cero cierra, y el evento no dice quién ni cuánto', async () => {
    const m = await pagada();
    expect(await m.salir()).toBe('ok');
    const [cerrada, sucia] = m.eventos.slice(-2);
    expect(cerrada).toMatchObject({
      tipo: 'folios.estadia-cerrada',
      carga: { reservaId: RESERVA, numero: 1001, salidaId: SALIDA, habitacion: '204' },
    });
    expect(Object.keys(cerrada?.carga ?? {})).toHaveLength(4);
    expect(sucia).toMatchObject({
      tipo: 'habitaciones.estado-cambiado',
      carga: { nuevo: 'sucia' },
    });
  });

  it('repetirlo no hace nada más; otro id dice que ya se hizo', async () => {
    const m = await pagada();
    expect([await m.salir(), await m.salir()]).toEqual(['ok', 'ok']);
    expect(m.eventos.filter((e) => e.tipo === 'folios.estadia-cerrada')).toHaveLength(1);
    expect(await m.salir(uuid(8202))).toBe('salida.ya_registrada');
  });

  it.each([
    ['salida.saldo_pendiente', sale(0)],
    ['salida.antes_de_tiempo', sale(1)],
    ['salida.sin_llegada', cuentaDe(sumarDias(HOY, -3))],
    ['salida.saldo_pendiente', sale(-9)],
  ])('%s', async (esperado, cuenta) => {
    const m = armar(cuenta);
    expect(await m.salir()).toBe(esperado);
    expect(m.eventos).toEqual([]);
  });

  it('lo que sobra se devuelve antes, y lo que sobra en una cuenta no paga la otra', async () => {
    const m = await pagada();
    m.estado.cuenta = { ...m.estado.cuenta, noches: m.estado.cuenta.noches.slice(1) };
    expect(await m.salir()).toBe('salida.saldo_a_favor');
    const dos = await pagada();
    dos.estado.repartos = { version: 1, porCargo: new Map([[null, [50, 50, 0, 0, 0]]]) };
    expect(await dos.salir()).toBe('salida.saldo_pendiente');
  });

  it('con PIN, solo mientras la reserva se ve con PIN', async () => {
    expect(await (await pagada()).salir(SALIDA, true)).toBe('ok');
    expect(await armar(sale(-1)).salir(SALIDA, true)).toBe('folio.reserva_no_encontrada');
  });
});

describe('después del check-out', () => {
  it('los cargos no cambian; el dinero se corrige como antes', async () => {
    const m = armar();
    expect(await m.consumo()).toBe('ok');
    expect(await m.pago(545_000n)).toBe('ok');
    expect(await m.salir()).toBe('ok');
    expect(await m.consumo()).toBe('folio.estadia_cerrada');
    const quien = contextoSolicitante(true);
    const puede = { autoriza: true, tambienPropios: true };
    const [consumo, pago] = m.movimientos;
    const anular = async (tipo: 'consumo' | 'pago', movimientoId = '') => {
      const pedido = { movimientoId, tipo, motivo: 'repetido' as const };
      const r = await m.anular.ejecutar(quien, RESERVA, pedido, puede);
      return r.ok ? 'ok' : r.error.codigo;
    };
    expect(await anular('consumo', consumo?.id)).toBe('folio.estadia_cerrada');
    expect(await anular('pago', pago?.id)).toBe('ok');
    expect(await m.pago(545_000n)).toBe('ok');
  });
});

describe('deshacerlo', () => {
  it('recepción, durante una hora; repetirlo no falla, y ese id ya no sirve', async () => {
    const m = await pagada();
    await m.salir();
    expect([await m.volver(), await m.volver()]).toEqual(['ok', 'ok']);
    expect(m.eventos.filter((e) => e.tipo === 'folios.salida-deshecha')).toHaveLength(1);
    expect(await m.salir()).toBe('salida.deshecha');
    expect(await m.salir(uuid(8203))).toBe('ok');
    expect(await m.volver()).toBe('salida.no_registrada');
  });

  it.each([
    ['T18:00:00Z', 0, false, 'ok'],
    ['T18:00:01Z', 0, false, 'salida.plazo_para_deshacer'],
    ['T18:00:01Z', 0, true, 'ok'],
    // El final del día siguiente en Bogotá.
    ['T04:59:59Z', 2, true, 'ok'],
    ['T05:00:00Z', 2, true, 'salida.plazo_para_deshacer'],
  ])('a las %s, %i días después, supervisa %s: %s', async (hora, dias, supervisa, esperado) => {
    const m = await pagada();
    await m.salir();
    m.estado.ahora = `${sumarDias(HOY, dias)}${hora}`;
    expect(await m.volver(supervisa)).toBe(esperado);
  });

  it('si otra persona ya está en la habitación, no', async () => {
    const m = await pagada();
    await m.salir();
    m.estado.ocupada = true;
    expect(await m.volver()).toBe('salida.habitacion_ocupada');
  });
});
