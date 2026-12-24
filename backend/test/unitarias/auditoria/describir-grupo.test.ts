import { describe, expect, it } from 'vitest';
import { describirEvento } from '../../../src/modulos/auditoria/dominio/describir-evento';

const nombres = {
  modulo: () => null,
  companias: new Map([['c1', 'Transportes Andinos']]),
  porId: new Map(),
};
const venta = { numero: 12, habitaciones: 2 };

describe('describir quién responde por un grupo (#246)', () => {
  it.each(['reservas.grupo-creado', 'reservas.habitaciones-apartadas'] as const)(
    '%s nombra a la empresa',
    (tipo) => {
      const carga = { ...venta, responsableId: null, companiaId: 'c1' };
      const { referencia, huespedId, cambios } = describirEvento(tipo, carga, nombres);
      expect({ referencia, huespedId }).toEqual({ referencia: '12', huespedId: null });
      expect(cambios).toContainEqual(
        expect.objectContaining({ campo: 'compania', despues: 'Transportes Andinos' }),
      );
    },
  );

  it('sin empresa solo dice a la persona', () => {
    const carga = { ...venta, responsableId: 'h1' };
    const detalle = describirEvento('reservas.grupo-creado', carga, nombres);
    expect(detalle.huespedId).toBe('h1');
    expect(detalle.cambios.map(({ campo }) => campo)).not.toContain('compania');
  });
});
