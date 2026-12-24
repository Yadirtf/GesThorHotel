import { randomUUID } from 'node:crypto';
import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { CompaniasConCreditoPg } from '../../src/modulos/companias/infraestructura/companias-con-credito-pg';
import { AnularMovimiento } from '../../src/modulos/folios/aplicacion/anular-movimiento';
import { ConsultarSinGarantia } from '../../src/modulos/folios/aplicacion/consultar-sin-garantia';
import { RegistrarDevolucion } from '../../src/modulos/folios/aplicacion/registrar-devolucion';
import { RegistrarPago } from '../../src/modulos/folios/aplicacion/registrar-pago';
import { LectorGarantiasPg } from '../../src/modulos/folios/infraestructura/lector-garantias-pg';
import { RepositorioFoliosPg } from '../../src/modulos/folios/infraestructura/repositorio-folios-pg';
import { cuentaDeReservaPg } from '../../src/modulos/reservas/infraestructura/cuenta-de-reserva-pg';
import { conCajaAbierta } from './apoyo-caja-abierta';
import { crearCompania } from './apoyo-companias';
import { codigo, hotelNuevo, s } from './apoyo-habitaciones';
import {
  cancelar,
  crear,
  dia,
  ejecutor,
  hotel,
  pedido,
  tipoCon,
  ultimas,
  vendedorDeGrupos,
} from './apoyo-reservas';

/** A quién le falta el anticipo, sobre la base real (#94). */
const reloj = { ahora: () => new Date() };
const folios = new RepositorioFoliosPg(ejecutor, cuentaDeReservaPg);
const pagar = new RegistrarPago(folios, reloj);
const devolver = new RegistrarDevolucion(folios, reloj);
const anular = new AnularMovimiento(folios, reloj, randomUUID);
/** Con el reloj del hotel adelantado esos días. */
const consultarEn = (dias: number) =>
  new ConsultarSinGarantia(
    new LectorGarantiasPg(ejecutor, cuentaDeReservaPg),
    new CompaniasConCreditoPg(ejecutor),
    ultimas,
    { ahora: () => new Date(Date.now() + dias * 86_400_000) },
  );
const cancelarUna = async (reservaId: string) => {
  const p = { reservaId, motivo: 'hotel', penalidadVista: '0.00' } as const;
  expect(codigo(await cancelar.ejecutar(hotel.centro, p))).toBe('ok');
};
const faltan = async (en = hotel.centro, dias = 0) =>
  (await consultarEn(dias).ejecutar(en)).reservas.map(({ reservaId }) => reservaId);

/** Dos noches de $ 120.000. */
async function vender(desde: number, companiaId: string | null = null, en = hotel.centro) {
  await conCajaAbierta(en);
  const { tipoId } = await tipoCon(1, en);
  const p = { ...pedido(tipoId, desde, desde + 2), companiaId };
  expect(codigo(await crear.ejecutar(en, p))).toBe('ok');
  return p.reservaId;
}
async function anticipar(reservaId: string) {
  const movimientoId = randomUUID();
  const r = await pagar.ejecutar(hotel.centro, {
    ...{ movimientoId, reservaId, medio: 'nequi' },
    ...{ monto: Dinero.dePesos(50_000n), saldoVisto: Dinero.dePesos(240_000n), cuenta: 1 },
  });
  expect(r.ok && r.valor.totales.saldo.aTexto()).toBe('190000.00');
  return movimientoId;
}
const darPlazo = (companiaId: string, dias: number | null) =>
  s.admin.pool.query('UPDATE companias SET plazo_dias = $1, cupo = NULL WHERE id = $2', [
    dias,
    companiaId,
  ]);
async function grupoDeDos(desde: number, companiaId: string | null = null) {
  await conCajaAbierta(hotel.centro);
  const { tipoId } = await tipoCon(2);
  const ids = [randomUUID(), randomUUID()] as const;
  const p = {
    ...{ grupoId: randomUUID(), responsableId: null, companiaId, planId: null },
    ...{ entrada: dia(desde), salida: dia(desde + 2), totalVisto: '480000.00' },
    habitaciones: ids.map((reservaId) => ({ reservaId, tipoId, personas: 2 })),
  };
  expect(codigo(await vendedorDeGrupos().crear(hotel.centro, p))).toBe('ok');
  return { grupoId: p.grupoId, tipoId, una: ids[0], otra: ids[1] };
}

describe('las reservas sin garantía', () => {
  it('el anticipo de una reserva futura la saca de la lista, y anularlo la devuelve', async () => {
    const [tarde, pronto] = [await vender(20), await vender(5)];
    const antes = await faltan();
    expect(antes.indexOf(pronto)).toBeLessThan(antes.indexOf(tarde));
    const movimientoId = await anticipar(tarde);
    expect(await faltan()).not.toContain(tarde);
    const pedidoAnular = { movimientoId, tipo: 'pago', motivo: 'repetido' } as const;
    expect(
      codigo(
        await anular.ejecutar(hotel.centro, tarde, pedidoAnular, {
          autoriza: true,
          tambienPropios: true,
        }),
      ),
    ).toBe('ok');
    expect(await faltan()).toContain(tarde);
  });

  it('entran la de hoy y la de mañana; no la que ya entró ni la cancelada', async () => {
    const [hoy, manana, cancelada] = [await vender(0), await vender(1), await vender(3)];
    await cancelarUna(cancelada);
    const lista = await faltan();
    expect(lista).toEqual(expect.arrayContaining([hoy, manana]));
    expect(lista).not.toContain(cancelada);
    const alDiaSiguiente = await faltan(hotel.centro, 1);
    expect(alDiaSiguiente).toContain(manana);
    expect(alDiaSiguiente).not.toContain(hoy);
  });

  it('devolver lo que sobra no la vuelve a poner; anular después ese pago, sí (#236)', async () => {
    const reservaId = await vender(9);
    const pagado = { reservaId, medio: 'nequi', cuenta: 1 } as const;
    const movimientoId = randomUUID();
    const total = Dinero.dePesos(240_000n);
    const pago = { ...pagado, movimientoId, monto: total, saldoVisto: total };
    expect(codigo(await pagar.ejecutar(hotel.centro, pago))).toBe('ok');
    // Le bajaron las dos noches a $ 1.000: quedan $ 238.000 a favor.
    await s.admin.pool.query('UPDATE noches_reserva SET precio = 1000 WHERE reserva_id = $1', [
      reservaId,
    ]);
    const sobra = Dinero.dePesos(238_000n);
    const devolucion = { ...pagado, movimientoId: randomUUID(), monto: sobra, aFavorVisto: sobra };
    expect(codigo(await devolver.ejecutar(hotel.centro, devolucion, false))).toBe('ok');
    expect(await faltan()).not.toContain(reservaId);
    const pedidoAnular = { movimientoId, tipo: 'pago', motivo: 'no-recibido' } as const;
    expect(
      codigo(
        await anular.ejecutar(hotel.centro, reservaId, pedidoAnular, {
          autoriza: true,
          tambienPropios: true,
        }),
      ),
    ).toBe('ok');
    expect(await faltan()).toContain(reservaId);
  });

  it('en un grupo, un anticipo cubre a todas mientras esa reserva siga en pie', async () => {
    const { grupoId, tipoId, una, otra } = await grupoDeDos(8);
    const despues = randomUUID();
    const mas = {
      ...{ grupoId, planId: null, entrada: dia(12), salida: dia(14), totalVisto: '240000.00' },
      habitaciones: [{ reservaId: despues, tipoId, personas: 2 }],
    };
    expect(codigo(await vendedorDeGrupos().agregar(hotel.centro, mas))).toBe('ok');
    expect(await faltan()).toEqual(expect.arrayContaining([una, otra, despues]));
    await anticipar(una);
    expect(await faltan()).not.toContain(otra);
    // La que pagó ya entró: sigue cubriendo a la que falta por llegar.
    expect(await faltan(hotel.centro, 9)).not.toContain(despues);
    await cancelarUna(una);
    expect(await faltan(hotel.centro, 9)).toContain(despues);
  });

  it('no se le pide a una empresa a la que el hotel le fía', async () => {
    const companiaId = await crearCompania(hotel.empresaId, 'Con plazo');
    await darPlazo(companiaId, null);
    const reservaId = await vender(12, companiaId);
    expect(await faltan()).toContain(reservaId);
    await darPlazo(companiaId, 30);
    expect(await faltan()).not.toContain(reservaId);
  });

  it('tampoco al grupo por el que responde esa empresa', async () => {
    const companiaId = await crearCompania(hotel.empresaId, 'Agencia');
    const { una, otra } = await grupoDeDos(15, companiaId);
    await darPlazo(companiaId, null);
    expect(await faltan()).toEqual(expect.arrayContaining([una, otra]));
    await darPlazo(companiaId, 30);
    const lista = await faltan();
    expect(lista).not.toContain(una);
    expect(lista).not.toContain(otra);
  });

  it('solo las de la sede activa de su hotel', async () => {
    const otro = await hotelNuevo();
    const [ajena, suya] = [await vender(6, null, otro.centro), await vender(6)];
    expect(await faltan(otro.centro)).toEqual([ajena]);
    expect(await faltan(hotel.playa)).not.toContain(suya);
    expect(await faltan()).not.toContain(ajena);
  });
});
