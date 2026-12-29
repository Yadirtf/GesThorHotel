import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { CargarConsumo } from '../../src/modulos/folios/aplicacion/cargar-consumo';
import { CerrarEstadia } from '../../src/modulos/folios/aplicacion/cerrar-estadia';
import { ReabrirEstadia } from '../../src/modulos/folios/aplicacion/reabrir-estadia';
import { SalirAntes } from '../../src/modulos/folios/aplicacion/salir-antes';
import { RegistrarPago } from '../../src/modulos/folios/aplicacion/registrar-pago';
import type { MotivoDeReabrir } from '../../src/modulos/folios/dominio/salida';
import { conCajaAbierta } from './apoyo-caja-abierta';
import { foliosPg } from './apoyo-folios';
import { codigo } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { alojable, llegar } from './apoyo-llegadas';
import { pesos } from './apoyo-repartos';
import { crear, hotel, otroEjecutor, pedido } from './apoyo-reservas';

/** El check-out sobre la base real y desde dos procesos (#102). */
const reloj = { ahora: () => new Date() };
const proceso = () => {
  const folios = foliosPg(otroEjecutor());
  return {
    cerrar: new CerrarEstadia(folios, reloj),
    reabrir: new ReabrirEstadia(folios, reloj),
    antes: new SalirAntes(folios, reloj),
    cargar: new CargarConsumo(folios, reloj),
    pagar: new RegistrarPago(folios, reloj),
  };
};
export const [uno, dos] = [proceso(), proceso()];

/** Una noche de $ 120.000, con el check-in hecho, de alguien que se va hoy. */
export async function saleHoy(en = hotel.centro) {
  const reserva = await alojable(-1, 0, en);
  expect(codigo(await llegar(reserva.id, { yaEstaba: true }, en))).toBe('ok');
  return reserva;
}
export const pagar = async (reservaId: string, desde = uno, en = hotel.centro) => {
  await conCajaAbierta(en);
  return codigo(
    await desde.pagar.ejecutar(en, {
      ...{ movimientoId: randomUUID(), reservaId, medio: 'efectivo', cuenta: 1 },
      ...{ monto: pesos(120_000n), saldoVisto: pesos(120_000n) },
    }),
  );
};
export async function pagada(en = hotel.centro) {
  const reserva = await saleHoy(en);
  expect(await pagar(reserva.id, uno, en)).toBe('ok');
  return reserva;
}
export const salir = async (
  reservaId: string,
  salidaId: string = randomUUID(),
  desde = uno,
  en: Solicitante = hotel.centro,
) => codigo(await desde.cerrar.ejecutar(en, { reservaId, salidaId }));
export const volver = async (
  reservaId: string,
  salidaId: string,
  desde = uno,
  en: Solicitante = hotel.centro,
  motivo: MotivoDeReabrir = 'sigue-alojado',
) =>
  codigo(
    await desde.reabrir.ejecutar(
      { ...en, acceso: { ...en.acceso, permisos: [] } },
      { reservaId, salidaId, motivo },
    ),
  );
export const consumo = async (reservaId: string, desde = uno) =>
  codigo(
    await desde.cargar.ejecutar(
      hotel.centro,
      { movimientoId: randomUUID(), reservaId, concepto: 'Agua', monto: pesos(5_000n) },
      false,
    ),
  );

export const estadoDe = async (habitacionId: string) =>
  (
    await filas<{ estado: string }>(
      'SELECT estado FROM estados_habitacion WHERE habitacion_id = $1',
      [habitacionId],
    )
  )[0]?.estado;
/** Quien llega hoy a la misma habitación. */
export async function siguiente(tipoDe: string, habitacionId: string) {
  const [tipo] = await filas<{ id: string }>(
    'SELECT tipo_id AS id FROM habitaciones WHERE id = $1',
    [tipoDe],
  );
  const p = { ...pedido(tipo!.id, 0, 2), habitacionId };
  expect(codigo(await crear.ejecutar(hotel.centro, p))).toBe('ok');
  return p.reservaId;
}
