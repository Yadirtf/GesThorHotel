import { fechaEn, horaEn, sumarDias } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, sinFuga } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { POLITICAS, politica } from './apoyo-politicas';
import {
  choque,
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { precios, TARIFAS } from './apoyo-tarifas';
import type { Respuesta } from './cliente';
import { usarIpsDesde } from './cliente';
import { correrEstadias } from '../integracion/rls/sembrar-estadia';

/** Cuánto se cobra y hasta cuándo (#95, ADR-0017 puntos 9 a 11): nada de lo que mande la app lo decide. */
const { hotelA, hotelB } = inject('entorno');
let dueno: Llamar;
let personal: Empleado[];
let tipoId: string;
let turno = 0;

usarIpsDesde(225);
/** Lo cancelado apunta a su reserva y la estadía a lo cancelado: se van antes de restaurar los hoteles. */
const limpiar = async (): Promise<void> => {
  const empresas = [[hotelA.empresaId, hotelB.empresaId]];
  await consultar('DELETE FROM estadias WHERE empresa_id = ANY($1)', empresas);
  await consultar('DELETE FROM cancelaciones WHERE empresa_id = ANY($1)', empresas);
  await restaurarHoteles();
};
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  personal = await recepcionistas(12);
  ({ tipoId } = await enVenta(dueno, 20));
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

/** Rota las cuentas: cancelar admite 10 por minuto a cada una. */
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
const ruta = (id: string) => `${RESERVAS}/${id}/cancelacion`;
const costo = (id: string) => alguien()('GET', ruta(id));
const cancelar = (id: string, motivo: string, penalidadVista: unknown) =>
  alguien()('POST', ruta(id), { motivo, penalidadVista });
async function condiciones(cambios: Record<string, unknown>): Promise<void> {
  const { version } = (await dueno('GET', POLITICAS)).json as { version: number };
  sinFuga(
    await dueno('PUT', POLITICAS, politica({ horaSalida: '00:00', ...cambios, version })),
    200,
    'políticas',
  );
}
const vender = async (desde = 10) =>
  (await vendida(alguien(), tipoId, { entrada: dia(desde), salida: dia(desde + 2) })).p.reservaId;
/** Las corre como si el tiempo hubiera pasado: la API usa el reloj de verdad. */
const correr = (id: string, desde: number) =>
  consultar(correrEstadias('reserva_id'), [id, dia(desde), dia(desde + 2)]);
const filas = (id: string) =>
  consultar<{ motivo: string; penalidad: string }>(
    'SELECT motivo, penalidad FROM cancelaciones WHERE reserva_id = $1',
    [id],
  );
const opciones = (r: Respuesta) =>
  Object.fromEntries(
    (r.json!.opciones as { motivo: string; penalidad: string }[]).map((o) => [
      o.motivo,
      o.penalidad,
    ]),
  );

describe('la penalidad', () => {
  it('ni más ni menos de lo que corresponde: otro valor no cancela nada', async () => {
    await condiciones({ diasCancelacionGratis: 7 });
    const id = await vender(1);
    expect(opciones(await costo(id))).toEqual({ huesped: '48000.00', hotel: '0.00' });
    for (const visto of [
      '0.00',
      '47999.99',
      '48000.01',
      '240000.00',
      '9999999999999999.99',
      '9007199254740993.00',
    ])
      choque(await cancelar(id, 'huesped', visto), 'reserva.penalidad_cambio', visto);
    choque(await cancelar(id, 'hotel', '48000.00'), 'reserva.penalidad_cambio');
    for (const visto of [48000, '-48000.00', '48000', '4.8e4', '99999999999999999.00'])
      sinFuga(await cancelar(id, 'huesped', visto), 400, String(visto));
    expect(await filas(id)).toEqual([]);
    const r = await cancelar(id, 'huesped', '048000.00');
    choque(r, 'reserva.penalidad_cambio');
    sinFuga(await cancelar(id, 'huesped', '48000.00'), 200, 'la debida');
    expect(await filas(id)).toEqual([{ motivo: 'huesped', penalidad: '48000.00' }]);
    // Ya cancelada, no hay cómo volverla gratis; el reintento devuelve lo que quedó.
    choque(await cancelar(id, 'hotel', '0.00'), 'reserva.ya_cancelada');
    expect((await cancelar(id, 'huesped', '0.00')).json?.cancelacion).toEqual({
      motivo: 'huesped',
      penalidad: '48000.00',
    });
    expect(await filas(id)).toHaveLength(1);
  });

  it('rige la política con que se vendió: cambiarla o cambiar la tarifa no abarata ni encarece', async () => {
    await condiciones({ diasCancelacionGratis: 7 });
    const cara = await vender(1);
    await condiciones({ diasCancelacionGratis: null });
    const gratis = await vender(1);
    sinFuga(await dueno('PATCH', TARIFAS, { precios: precios(tipoId, '900000') }), 200, 'tarifa');
    expect(opciones(await costo(cara)).huesped).toBe('48000.00');
    await condiciones({ diasCancelacionGratis: 7 });
    expect(opciones(await costo(gratis)).huesped).toBe('0.00');
    sinFuga(await dueno('PATCH', TARIFAS, { precios: precios(tipoId, '120000') }), 200, 'tarifa');
    sinFuga(await cancelar(cara, 'huesped', '48000.00'), 200, 'cara');
    sinFuga(await cancelar(gratis, 'huesped', '0.00'), 200, 'gratis');
  });

  it('el 20 % se corta hacia abajo en pesos: nunca pasa del tope legal', async () => {
    await condiciones({ diasCancelacionGratis: 7 });
    const id = await vender(1);
    await consultar('UPDATE noches_reserva SET precio = 100002 WHERE reserva_id = $1', [id]);
    // 200.004 × 20 % = 40.000,80.
    expect(opciones(await costo(id)).huesped).toBe('40000.00');
    sinFuga(await cancelar(id, 'huesped', '40000.00'), 200, 'cortada');
  });

  it('la hora límite: la que ya pasó cobra y la que viene es gratis', async () => {
    const ahora = new Date();
    const hora = Number(horaEn(ahora, 'America/Bogota').slice(0, 2));
    const hoy = fechaEn(ahora, 'America/Bogota');
    const pasada = hora === 0 ? 0 : hora - 1;
    for (const [h, desde, cobra] of [
      [pasada, hora === 0 ? 0 : 1, true],
      [(hora + 2) % 24, hora + 2 > 23 ? 2 : 1, false],
    ] as const) {
      const horaEntrada = `${String(h).padStart(2, '0')}:00`;
      await condiciones({ horaEntrada, diasCancelacionGratis: 1 });
      const id = await vender(desde);
      const r = await costo(id);
      expect(r.json?.gratisHasta).toEqual({ fecha: sumarDias(hoy, desde - 1), hora: horaEntrada });
      expect(opciones(r).huesped, horaEntrada).toBe(cobra ? '48000.00' : '0.00');
      sinFuga(await cancelar(id, 'huesped', cobra ? '48000.00' : '0.00'), 200, horaEntrada);
    }
  });
});

describe('los plazos', () => {
  it('cada día ofrece lo suyo y ningún otro motivo se acepta aunque se mande', async () => {
    await condiciones({ diasCancelacionGratis: null });
    const id = await vender();
    for (const [desde, puede] of [
      [1, ['huesped', 'hotel']],
      [0, ['huesped', 'hotel']],
      [-1, ['hotel', 'no-show']],
      [-2, ['no-show']],
      [-7, ['no-show']],
      [-8, []],
      [-400, []],
    ] as const) {
      await correr(id, desde);
      expect(Object.keys(opciones(await costo(id))), String(desde)).toEqual(puede);
      for (const motivo of ['huesped', 'hotel', 'no-show'].filter(
        (m) => !(puede as readonly string[]).includes(m),
      ))
        choque(
          await cancelar(id, motivo, '0.00'),
          'reserva.no_se_puede_cancelar',
          `${desde} ${motivo}`,
        );
      expect(await filas(id)).toEqual([]);
    }
  });

  it('no llegó: cobra lo suyo, deja su propio evento y no se convierte en un error del hotel', async () => {
    await condiciones({ diasCancelacionGratis: 0, horaEntrada: '15:00' });
    const id = await vender();
    await correr(id, -1);
    choque(await cancelar(id, 'no-show', '0.00'), 'reserva.penalidad_cambio');
    sinFuga(await cancelar(id, 'no-show', '48000.00'), 200, 'no llegó');
    choque(await cancelar(id, 'hotel', '0.00'), 'reserva.ya_cancelada');
    const eventos = await consultar<{ tipo: string }>(
      "SELECT tipo FROM plataforma.outbox WHERE carga->>'reservaId' = $1 AND tipo <> 'reservas.reserva-creada'",
      [id],
    );
    expect(eventos).toEqual([{ tipo: 'reservas.no-show-marcado' }]);
  });
});
