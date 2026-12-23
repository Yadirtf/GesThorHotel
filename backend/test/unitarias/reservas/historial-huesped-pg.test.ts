import { describe, expect, it } from 'vitest';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { leerDeHuesped } from '../../../src/modulos/reservas/infraestructura/historial-huesped-pg';

const FILA = { reservaId: 'r1', sedeId: 's1', numero: 1042, tipoId: 't1', total: '180000.00' };

/** Qué se hace con lo que responde la base (#84); la consulta se prueba en integración. */
const leer = (fila: object) => {
  const execute = () => Promise.resolve({ rows: [{ ...FILA, ...fila }] });
  return leerDeHuesped({ execute } as unknown as Transaccion, 'h1', 21);
};

describe('historial de un huésped en la base', () => {
  it('una reserva en pie no trae cancelación', async () => {
    const [reserva] = await leer({ motivo: null, penalidad: null });
    expect(reserva).toMatchObject({ numero: 1042, cancelacion: null });
    expect(reserva?.total.aTexto()).toBe('180000.00');
  });

  it('una cancelada dice por qué y cuánto se cobra', async () => {
    const [reserva] = await leer({ motivo: 'no-show', penalidad: '36000.00' });
    expect(reserva?.cancelacion?.motivo).toBe('no-show');
    expect(reserva?.cancelacion?.penalidad.aTexto()).toBe('36000.00');
    expect(reserva).not.toHaveProperty('motivo');
  });
});
