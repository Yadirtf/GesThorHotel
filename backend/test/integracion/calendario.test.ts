import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { NombresHuespedesPg } from '../../src/modulos/huespedes/infraestructura/nombres-huespedes-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { ConsultarCalendario } from '../../src/modulos/reservas/aplicacion/consultar-calendario';
import { NombresCompaniasPg } from '../../src/modulos/companias/infraestructura/repositorio-companias-pg';
import { CalendarioPg } from '../../src/modulos/reservas/infraestructura/calendario-pg';
import { codigo, hotelNuevo, s } from './apoyo-habitaciones';
import {
  cancelar,
  crear,
  dia,
  ejecutor,
  hotel,
  otraInstancia,
  pedido,
  tipoCon,
} from './apoyo-reservas';

/** El calendario sobre la base real (#85). */
const consultar = new ConsultarCalendario(
  new CalendarioPg(ejecutor, habitacionesVendiblesPg),
  new NombresHuespedesPg(ejecutor),
  new NombresCompaniasPg(ejecutor),
  { ahora: () => new Date() },
);
const ver = async (quien: Solicitante, desde = 0, noches = 31) => {
  const r = await consultar.ejecutar(quien, { desde: dia(desde), noches }, false);
  if (!r.ok) throw new Error('No se pudo leer');
  return r.valor;
};
const reservasDe = async (quien: Solicitante, id: string, desde?: number, noches?: number) =>
  (await ver(quien, desde, noches)).habitaciones
    .find((h) => h.habitacionId === id)
    ?.estadias.map((e) => e.numero);
const vender = async (tipoId: string, habitacionId: string, desde: number, hasta: number) => {
  const r = await crear.ejecutar(hotel.centro, {
    ...pedido(tipoId, desde, hasta),
    habitacionId,
  });
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};

describe('calendario en la base', () => {
  it('cada reserva sale en su habitación solo los días que ocupa', async () => {
    const { tipoId, ids } = await tipoCon(2);
    const { numero } = await vender(tipoId, ids[1]!, 10, 12);
    expect(await reservasDe(hotel.centro, ids[1]!)).toEqual([numero]);
    expect(await reservasDe(hotel.centro, ids[0]!)).toEqual([]);
    // El día que sale también se ve; el siguiente, ya no.
    expect(await reservasDe(hotel.centro, ids[1]!, 12, 5)).toEqual([numero]);
    expect(await reservasDe(hotel.centro, ids[1]!, 13, 5)).toEqual([]);
    expect(await reservasDe(hotel.centro, ids[1]!, 11, 1)).toEqual([numero]);
    expect(await reservasDe(hotel.centro, ids[1]!, 5, 5)).toEqual([]);
    expect(await reservasDe(hotel.centro, ids[1]!, 10, 1)).toEqual([numero]);
  });

  it('una cancelada se quita y deja la habitación para otra', async () => {
    const { tipoId, ids } = await tipoCon(1);
    const { reservaId } = await vender(tipoId, ids[0]!, 10, 12);
    const cancelada = { motivo: 'hotel' as const, penalidadVista: '0.00' };
    expect(codigo(await cancelar.ejecutar(hotel.centro, { reservaId, ...cancelada }))).toBe('ok');
    expect(await reservasDe(hotel.centro, ids[0]!)).toEqual([]);
    const { numero } = await vender(tipoId, ids[0]!, 10, 12);
    expect(await reservasDe(hotel.centro, ids[0]!)).toEqual([numero]);
  });

  it('una desactivada solo sale si tiene reservas; y si cambió de tipo, dice el que se vendió', async () => {
    const [vendido, otro] = [await tipoCon(2), await tipoCon(1)];
    const [conReserva, sin] = vendido.ids as [string, string];
    await vender(vendido.tipoId, conReserva, 10, 12);
    const { rowCount } = await s.admin.pool.query(
      'UPDATE habitaciones SET tipo_id = $2 WHERE id = $1',
      [conReserva, otro.tipoId],
    );
    expect(rowCount).toBe(1);
    await s.admin.pool.query("UPDATE habitaciones SET estado = 'inactiva' WHERE id = $1", [sin]);
    const { habitaciones } = await ver(hotel.centro);
    expect(habitaciones.find((h) => h.habitacionId === conReserva)).toMatchObject({
      estado: 'sucia',
      estadias: [{ tipoVendidoId: vendido.tipoId }],
    });
    expect(habitaciones.find((h) => h.habitacionId === sin)).toBeUndefined();
  });

  it('no se ve nada de otra sede ni de otro hotel', async () => {
    const { tipoId, ids } = await tipoCon(1);
    await vender(tipoId, ids[0]!, 10, 12);
    const ajeno = await hotelNuevo();
    for (const quien of [hotel.playa, ajeno.centro]) {
      const texto = JSON.stringify(await ver(quien));
      expect(texto).not.toContain(ids[0]);
      expect(texto).not.toContain(tipoId);
    }
  });

  it('un solo día trae a quien sale, a quien llega y a quien sigue (#88)', async () => {
    const { tipoId, ids } = await tipoCon(3);
    const [cambia, sigue, libre] = ids as [string, string, string];
    const sale = await vender(tipoId, cambia, 10, 12);
    const llega = await vender(tipoId, cambia, 12, 14);
    const queda = await vender(tipoId, sigue, 11, 14);
    const manana = await vender(tipoId, libre, 13, 14);
    expect(await reservasDe(hotel.centro, cambia, 12, 1)).toEqual([sale.numero, llega.numero]);
    expect(await reservasDe(hotel.centro, sigue, 12, 1)).toEqual([queda.numero]);
    expect(await reservasDe(hotel.centro, libre, 12, 1)).toEqual([]);
    expect(await reservasDe(hotel.centro, libre, 13, 1)).toEqual([manana.numero]);
  });

  it('una venta entre las dos lecturas no se ve a medias', async () => {
    const { tipoId, ids } = await tipoCon(1);
    const conVenta = new CalendarioPg(ejecutor, {
      ...habitacionesVendiblesPg,
      plano: async (tx) => {
        const plano = await habitacionesVendiblesPg.plano(tx);
        await vender(tipoId, ids[0]!, 10, 12);
        return plano;
      },
    });
    const { estadias } = await conVenta.leer(
      contextoDe(hotel.centro),
      {
        desde: dia(0),
        hasta: dia(20),
      },
      dia(0),
    );
    expect(estadias.filter((e) => e.habitacionId === ids[0])).toEqual([]);
    expect(await reservasDe(hotel.centro, ids[0]!)).toHaveLength(1);
  });

  it('dos a la vez por la misma habitación elegida: una la recibe y la otra lo sabe', async () => {
    const { tipoId, ids } = await tipoCon(2);
    // Cada instancia con sus turnos en memoria: aquí las ordena la base.
    const r = await Promise.all(
      [crear, otraInstancia].map((i) =>
        i.ejecutar(hotel.centro, { ...pedido(tipoId), habitacionId: ids[1]! }),
      ),
    );
    expect(r.map(codigo).sort()).toEqual(['ok', 'reserva.habitacion_ocupada']);
    const inventada = { ...pedido(tipoId), habitacionId: randomUUID() };
    expect(codigo(await crear.ejecutar(hotel.centro, inventada))).toBe(
      'reserva.habitacion_ocupada',
    );
  });
});
