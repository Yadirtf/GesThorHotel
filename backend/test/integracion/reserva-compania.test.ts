import { randomInt, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { pedido as huespedNuevo } from '../unitarias/huespedes/huespedes-en-memoria';
import { codigo, hotelNuevo, s } from './apoyo-habitaciones';
import { casos, documento, filas, hotelConContacto } from './apoyo-huespedes';
import { crear, hotel, pedido, tipoCon, ultimas } from './apoyo-reservas';

/** Por cuál empresa viene una reserva (#92) sobre la base real. */
const crearCompania = async (empresaId: string, razonSocial: string, archivada = false) => {
  const id = randomUUID();
  await filas(
    `INSERT INTO companias (empresa_id, id, nit, razon_social, correo, archivada)
     VALUES ($1, $2, $3, $4, 'pagos@andinos.com', $5)`,
    [empresaId, id, String(randomInt(100_000_000, 999_999_999)), razonSocial, archivada],
  );
  return id;
};
const guardada = async (reservaId: string) =>
  (
    await filas<{ c: string | null }>('SELECT compania_id AS c FROM reservas WHERE id = $1', [
      reservaId,
    ])
  )[0]?.c;
let tipoId: string;
beforeAll(async () => {
  ({ tipoId } = await tipoCon(3));
});

describe('la empresa de una reserva sobre la base real', () => {
  it('queda en la reserva y la lista dice su nombre, aunque la archiven', async () => {
    const companiaId = await crearCompania(hotel.empresaId, 'Transportes Andinos');
    const p = { ...pedido(tipoId, 10, 12), companiaId };
    expect(await crear.ejecutar(hotel.centro, p)).toMatchObject({
      valor: { compania: 'Transportes Andinos' },
    });
    expect(await guardada(p.reservaId)).toBe(companiaId);
    await filas('UPDATE companias SET archivada = true WHERE id = $1', [companiaId]);
    const { reservas } = await ultimas.ejecutar(hotel.centro, null);
    expect(reservas.find((r) => r.reservaId === p.reservaId)?.compania).toBe('Transportes Andinos');
    // El mismo pedido otra vez es un reintento; otra venta para ella ya no se puede.
    expect(codigo(await crear.ejecutar(hotel.centro, p))).toBe('ok');
    const otra = { ...pedido(tipoId, 20, 22), companiaId };
    expect(codigo(await crear.ejecutar(hotel.centro, otra))).toBe('reserva.compania_no_disponible');
  });

  it('la de otro hotel no se puede usar, y la base tampoco la acepta', async () => {
    const ajeno = await hotelNuevo();
    const companiaId = await crearCompania(ajeno.empresaId, 'Ajena');
    const p = { ...pedido(tipoId, 30, 32), companiaId };
    expect(codigo(await crear.ejecutar(hotel.centro, p))).toBe('reserva.compania_no_disponible');
    expect(await guardada(p.reservaId)).toBeUndefined();
    const propia = pedido(tipoId, 30, 32);
    expect(codigo(await crear.ejecutar(hotel.centro, propia))).toBe('ok');
    await expect(
      filas('UPDATE reservas SET compania_id = $1 WHERE id = $2', [companiaId, propia.reservaId]),
    ).rejects.toMatchObject({ constraint: 'reservas_compania' });
  });

  it('una vez vendida, la API no la puede cambiar', async () => {
    const companiaId = await crearCompania(hotel.empresaId, 'Fija');
    const p = { ...pedido(tipoId, 40, 42), companiaId };
    expect(codigo(await crear.ejecutar(hotel.centro, p))).toBe('ok');
    await expect(
      ejecutarEnEmpresa(s.app, contextoDe(hotel.centro), (tx) =>
        tx.execute(sql`UPDATE reservas SET compania_id = NULL WHERE id = ${p.reservaId}`),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('con los datos del huésped hace falta que haya aceptado el texto que la nombra', async () => {
    const otro = await hotelConContacto();
    const suyo = await tipoCon(2, otro.centro);
    const companiaId = await crearCompania(otro.empresaId, 'Andinos');
    const h = huespedNuevo({ documento: documento() });
    expect(codigo(await casos().registrar.ejecutar(otro.centro, h))).toBe('ok');
    const con = (desde: number) => ({
      ...pedido(suyo.tipoId, desde, desde + 2),
      companiaId,
      huespedId: h.huespedId,
    });
    expect(codigo(await crear.ejecutar(otro.centro, con(10)))).toBe('ok');
    await filas(
      "UPDATE autorizaciones_huesped SET version_texto = '2026-12-22' WHERE huesped_id = $1",
      [h.huespedId],
    );
    expect(codigo(await crear.ejecutar(otro.centro, con(20)))).toBe(
      'reserva.huesped_no_cubre_compania',
    );
    expect(codigo(await crear.ejecutar(otro.centro, { ...con(20), companiaId: null }))).toBe('ok');
  });
});
