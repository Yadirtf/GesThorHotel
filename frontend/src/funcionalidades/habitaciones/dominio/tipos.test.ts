import { describe, expect, it } from 'vitest';

import { cambiosDeTipo, conCamas, personasEn, PUNTOS_DE_PARTIDA, validarTipo } from './tipos';

const tipo = {
  tipoId: 't',
  nombre: 'Doble',
  capacidad: 2,
  camas: { doble: 1 },
  amenidades: ['televisor' as const],
};

describe('tipos de habitación', () => {
  it('deduce cuántas personas duermen', () => {
    expect(PUNTOS_DE_PARTIDA.map((p) => personasEn(p.camas))).toEqual([1, 2, 2, 4]);
    expect(personasEn({ king: 10, queen: 10 })).toBe(20);
  });

  it('una clase en cero desaparece', () => {
    expect(conCamas({ doble: 1 }, 'doble', 0)).toEqual({});
    expect(conCamas({ doble: 1 }, 'king', 2)).toEqual({ doble: 1, king: 2 });
  });

  it('marca todo lo que falta de una vez', () => {
    const r = validarTipo({ nombre: ' ', capacidad: 0, camas: {}, amenidades: [] });
    expect(r.ok ? [] : Object.keys(r.error)).toEqual(['nombre', 'camas', 'capacidad']);
    expect(validarTipo({ ...tipo, camas: { doble: 10, king: 10, queen: 1 } }).ok).toBe(false);
    expect(validarTipo({ ...tipo, nombre: '  Doble   grande ' })).toMatchObject({
      valor: { nombre: 'Doble grande' },
    });
  });

  it('manda solo lo que cambió', () => {
    expect(cambiosDeTipo(tipo, { ...tipo, camas: { doble: 1, king: 0 } })).toEqual({});
    expect(cambiosDeTipo(tipo, { ...tipo, capacidad: 3, amenidades: [] })).toEqual({
      capacidad: 3,
      amenidades: [],
    });
  });
});
