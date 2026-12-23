import { describe, expect, it } from 'vitest';
import { describirEvento } from '../../../src/modulos/auditoria/dominio/describir-evento';
import { SIN_DETALLE } from '../../../src/modulos/auditoria/dominio/movimiento';

const nombres = {
  porId: new Map([['s1', 'Centro']]),
  companias: new Map([['s1', 'Viajes']]),
} as unknown as Parameters<typeof describirEvento>[2];

describe('las compañías en Actividad', () => {
  it('aunque su id sea el de una sede, se nombra la compañía; y se dice que quedó sin tope', () => {
    const carga = { companiaId: 's1', credito: { plazoDias: 90, cupo: null } };
    expect(describirEvento('companias.compania-creada', carga, nombres)).toMatchObject({
      referencia: 'Viajes',
      cambios: [
        { campo: 'plazoDias', antes: null, despues: '90' },
        { campo: 'cupo', antes: null, despues: null },
      ],
    });
  });

  it('el crédito de una compañía dice cuánto era y cuánto es (#92)', () => {
    const carga = {
      companiaId: 's1',
      campos: ['correo', 'credito'],
      anterior: null,
      nueva: { plazoDias: 30, cupo: '5000000.00' },
    };
    expect(describirEvento('companias.compania-actualizada', carga, nombres)).toMatchObject({
      referencia: 'Viajes',
      campos: ['correo'],
      cambios: [
        { campo: 'plazoDias', antes: null, despues: '30' },
        { campo: 'cupo', antes: null, despues: '5000000.00' },
      ],
    });
    expect(
      describirEvento('companias.compania-creada', { companiaId: 'x', credito: null }, nombres),
    ).toEqual(SIN_DETALLE);
  });
});
