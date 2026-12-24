import { describe, expect, it } from 'vitest';
import type { PedidoDeReserva } from '../../../src/modulos/reservas/aplicacion/crear-reserva';
import { ANA, ANDINOS, quien, RETIRADO, sedeEnMemoria, uuid } from './reservas-en-memoria';

/** Reservar para alguien que viene por una empresa o agencia (#92). */
const pedido = (cambios: Partial<PedidoDeReserva> = {}): PedidoDeReserva => ({
  reservaId: uuid(701),
  tipoId: uuid(1),
  entrada: '2027-01-10',
  salida: '2027-01-12',
  personas: 2,
  huespedId: ANA,
  planId: null,
  companiaId: ANDINOS,
  habitacionId: null,
  totalVisto: '360000.00',
  ...cambios,
});
const armar = () => {
  const sede = sedeEnMemoria();
  const codigo = async (cambios: Partial<PedidoDeReserva> = {}) => {
    const r = await sede.crear.ejecutar(quien, pedido(cambios));
    return r.ok ? 'ok' : r.error.codigo;
  };
  return { sede, codigo };
};

describe('la empresa de una reserva', () => {
  it('se guarda y se dice por su nombre, aunque después la archiven', async () => {
    const { sede, codigo } = armar();
    expect(await codigo()).toBe('ok');
    sede.companias[0]!.archivada = true;
    const [vista] = (await sede.ultimas.ejecutar(quien, null)).reservas;
    expect(vista?.compania).toBe('Transportes Andinos');
    expect(vista).not.toHaveProperty('companiaId');
  });

  it('no va en el evento: una persona y su empresa juntas son un dato personal', async () => {
    const { sede, codigo } = armar();
    await codigo();
    expect(JSON.stringify(sede.eventos)).not.toContain(ANDINOS);
  });

  it('una archivada, ajena o inventada no se puede usar, y no dice cuál es el caso', async () => {
    const { sede, codigo } = armar();
    expect(await codigo({ companiaId: uuid(402) })).toBe('reserva.compania_no_disponible');
    expect(await codigo({ companiaId: uuid(999) })).toBe('reserva.compania_no_disponible');
    expect(sede.reservas).toEqual([]);
  });

  it('con sus datos, tiene que haber autorizado guardarla; sin sus datos, no hace falta', async () => {
    const { sede, codigo } = armar();
    sede.autorizado.cubreCompania = false;
    expect(await codigo()).toBe('reserva.huesped_no_cubre_compania');
    expect(await codigo({ companiaId: null })).toBe('ok');
    expect(await codigo({ reservaId: uuid(702), huespedId: null })).toBe('ok');
    expect(await codigo({ reservaId: uuid(703), huespedId: RETIRADO })).toBe(
      'reserva.huesped_no_disponible',
    );
  });

  it('un reintento recibe la suya aunque ya esté archivada; con otra empresa es otro pedido', async () => {
    const { sede, codigo } = armar();
    expect(await codigo()).toBe('ok');
    sede.companias[0]!.archivada = true;
    expect(await codigo()).toBe('ok');
    expect(await codigo({ companiaId: null })).toBe('reserva.id_en_uso');
    expect(sede.reservas).toHaveLength(1);
  });
});
