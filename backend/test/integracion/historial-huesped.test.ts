import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { RolEfectivo } from '../../src/compartido/dominio/permisos';
import { NombresHuespedesPg } from '../../src/modulos/huespedes/infraestructura/nombres-huespedes-pg';
import { NombresInventarioPg } from '../../src/modulos/habitaciones/infraestructura/nombres-inventario-pg';
import { HistorialDeHuesped } from '../../src/modulos/reservas/aplicacion/historial-de-huesped';
import { leerDeHuesped } from '../../src/modulos/reservas/infraestructura/historial-huesped-pg';
import {
  codigo as codigoHuesped,
  pedido as huespedNuevo,
} from '../unitarias/huespedes/huespedes-en-memoria';
import { codigo } from './apoyo-habitaciones';
import { casos, documento, hotelConContacto, planDe } from './apoyo-huespedes';
import { alojable, deshacer, llegar } from './apoyo-llegadas';
import { cancelar, crear, dia, ejecutor, pedido, reservas, tipoCon } from './apoyo-reservas';

/** El historial de un huésped (#84) sobre la base real: sus sedes, su orden y sus permisos. */
const historial = new HistorialDeHuesped(
  reservas(),
  new NombresInventarioPg(ejecutor),
  new NombresHuespedesPg(ejecutor),
);
const c = casos();
let hotel: Awaited<ReturnType<typeof hotelConContacto>>;
let ajeno: typeof hotel;
let huespedId: string;
const sedesDe = () => [hotel.centro.acceso.sedeActivaId, hotel.playa.acceso.sedeActivaId] as const;
const como = (centro: RolEfectivo, playa: RolEfectivo): Solicitante => {
  const [idCentro, idPlaya] = sedesDe();
  const sedes = [
    { sedeId: idCentro, nombre: 'Centro', rol: centro },
    { sedeId: idPlaya, nombre: 'Playa', rol: playa },
  ];
  return { ...hotel.centro, acceso: { ...hotel.centro.acceso, sedes } };
};
const ver = async (quien: Solicitante, id = huespedId) => {
  const r = await historial.ejecutar(quien, id);
  return r.ok ? r.valor.reservas.map((v) => [v.sede, v.numero, v.entrada]) : r.error.codigo;
};

beforeAll(async () => {
  [hotel, ajeno] = [await hotelConContacto(), await hotelConContacto()];
  const h = huespedNuevo({ documento: documento() });
  expect(codigoHuesped(await c.registrar.ejecutar(hotel.centro, h))).toBe('ok');
  ({ huespedId } = h);
  for (const [quien, desde] of [
    [hotel.centro, 10],
    [hotel.playa, 30],
    [hotel.centro, 20],
  ] as const) {
    const { tipoId } = await tipoCon(1, quien);
    const p = { ...pedido(tipoId, desde, desde + 2), huespedId };
    expect(codigo(await crear.ejecutar(quien, p))).toBe('ok');
    if (desde === 20) {
      const fin = { reservaId: p.reservaId, motivo: 'huesped', penalidadVista: '0.00' } as const;
      expect(codigo(await cancelar.ejecutar(quien, fin))).toBe('ok');
    }
  }
  const { tipoId } = await tipoCon(1, hotel.centro);
  expect(codigo(await crear.ejecutar(hotel.centro, pedido(tipoId)))).toBe('ok');
});

describe('historial del huésped sobre la base real', () => {
  it('junta las sedes, de la más reciente a la más antigua, con su total y si se canceló', async () => {
    const r = await historial.ejecutar(como('dueno', 'dueno'), huespedId);
    if (!r.ok) throw new Error(r.error.codigo);
    expect(
      r.valor.reservas.map((v) => [v.sede, v.entrada, v.total.aTexto(), v.cancelacion?.motivo]),
    ).toEqual([
      ['Playa', dia(30), '240000.00', undefined],
      ['Centro', dia(20), '240000.00', 'huesped'],
      ['Centro', dia(10), '240000.00', undefined],
    ]);
    expect(r.valor.reservas.every((v) => v.tipo.startsWith('Tipo '))).toBe(true);
  });

  it('recepción en Centro y contaduría en Playa: solo lo de Centro', async () => {
    expect(await ver(como('recepcion', 'contador'))).toEqual([
      ['Centro', 1002, dia(20)],
      ['Centro', 1001, dia(10)],
    ]);
  });

  it('también cuenta donde se alojó en una reserva de otro, y deja de contar si se deshace', async () => {
    const h = huespedNuevo({ documento: documento() });
    expect(codigoHuesped(await c.registrar.ejecutar(hotel.centro, h))).toBe('ok');
    const { id } = await alojable(0, 2, hotel.centro);
    const llegadaId = randomUUID();
    const llegada = { llegadaId, huespedId: h.huespedId };
    expect(codigo(await llegar(id, llegada, hotel.centro))).toBe('ok');
    expect(await ver(como('dueno', 'dueno'), h.huespedId)).toEqual([
      ['Centro', expect.any(Number), dia(0)],
    ]);
    expect(codigo(await deshacer(id, llegadaId, hotel.centro))).toBe('ok');
    expect(await ver(como('dueno', 'dueno'), h.huespedId)).toEqual([]);
  });

  it('otro hotel no lo encuentra, aunque sepa el id', async () => {
    const { acceso } = ajeno.centro;
    const sedes = acceso.sedes.map((sede) => ({ ...sede, nombre: 'Ajena', rol: 'dueno' as const }));
    expect(await ver({ ...ajeno.centro, acceso: { ...acceso, sedes } })).toBe(
      'reserva.huesped_no_encontrado',
    );
    expect(await ver(como('dueno', 'dueno'), randomUUID())).toBe('reserva.huesped_no_encontrado');
  });

  it('entra por el índice del huésped, sin recorrer las reservas del hotel', async () => {
    const plan = await planDe(hotel, (tx) => leerDeHuesped(tx, huespedId, 21));
    expect(plan).toContain('reservas_por_huesped');
  });

  it('si retira su autorización, deja de verse', async () => {
    await c.autorizacion.ejecutar(hotel.centro, huespedId, {
      decision: 'revocada',
      canal: 'presencial',
    });
    expect(await ver(como('dueno', 'dueno'))).toBe('reserva.historial_bloqueado');
  });
});
