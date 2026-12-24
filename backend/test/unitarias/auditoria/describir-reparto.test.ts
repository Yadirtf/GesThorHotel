import { describe, expect, it } from 'vitest';
import { describirEvento } from '../../../src/modulos/auditoria/dominio/describir-evento';

const nombres = { modulo: () => null, companias: new Map(), porId: new Map() };
const de = (tipo: Parameters<typeof describirEvento>[0], carga: object) =>
  describirEvento(tipo, carga, nombres);
const hecho = { numero: 1042, huespedId: null, cuentasAntes: 1, cuentas: 2 };

describe('describir quién paga (#96)', () => {
  it('dice en cuántas quedó y el reparto del hospedaje, sin nombrar los consumos', () => {
    const hospedaje = { antes: [100, 0, 0, 0, 0], ahora: [0, 100, 0, 0, 0] };
    expect(de('folios.cuenta-repartida', { ...hecho, hospedaje, consumos: 1 })).toMatchObject({
      referencia: '1042',
      cambios: [
        { campo: 'cuentas', antes: '1', despues: '2' },
        { campo: 'pagaHospedaje', antes: '100', despues: '0-100' },
        { campo: 'consumosRepartidos', antes: null, despues: '1' },
      ],
    });
  });

  it('si solo se mueven consumos, dice cuántos', () => {
    const carga = { ...hecho, cuentasAntes: 2, hospedaje: null, consumos: 3 };
    expect(de('folios.cuenta-repartida', carga).cambios).toEqual([
      { campo: 'consumosRepartidos', de: null, antes: null, despues: '3' },
    ]);
  });

  it('una carga que no cuadra no falla', () => {
    expect(de('folios.cuenta-repartida', { hospedaje: 'x', consumos: [] })).toMatchObject({
      cambios: [],
    });
  });

  it('un pago dice su cuenta solo si no es la 1', () => {
    const campos = (cuenta: number) =>
      de('folios.pago-registrado', { pago: '1000.00', medio: 'nequi', cuenta }).cambios.map(
        (c) => c.campo,
      );
    expect(campos(1)).toEqual(['pago', 'medio']);
    expect(campos(2)).toEqual(['pago', 'medio', 'cuenta']);
  });

  it('un consumo anulado dice qué cuenta lo pagaba, si era otra', () => {
    const cambios = (cuenta: number | null) =>
      de('folios.consumo-anulado', { consumo: '1000.00', cuenta }).cambios.map((c) => c.campo);
    expect(cambios(2)).toEqual(['consumo', 'cuenta']);
    expect(cambios(1)).toEqual(['consumo']);
    expect(cambios(null)).toEqual(['consumo']);
  });
});
