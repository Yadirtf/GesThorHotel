import { describe, expect, it } from 'vitest';
import { describirEvento } from '../../../src/modulos/auditoria/dominio/describir-evento';

describe('describir un convenio (#92)', () => {
  it('un convenio: de qué empresa y con qué tarifa queda', () => {
    const nombres = {
      modulo: () => null,
      companias: new Map([['c1', 'Andinos']]),
      porId: new Map(),
    };
    const carga = { companiaId: 'c1', anterior: null, nueva: 'Corporativa' };
    expect(describirEvento('tarifas.convenio-cambiado', carga, nombres)).toMatchObject({
      referencia: 'Andinos',
      cambios: [{ campo: 'convenio', antes: null, despues: 'Corporativa' }],
    });
  });
});
