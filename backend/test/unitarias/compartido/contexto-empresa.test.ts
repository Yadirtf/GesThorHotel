import { describe, expect, it } from 'vitest';
import { crearContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';

const EMPRESA = '11111111-1111-4111-8111-111111111111';
const SEDE = '22222222-2222-4222-8222-222222222222';
const OTRA_SEDE = '33333333-3333-4333-8333-333333333333';
const USUARIO = '44444444-4444-4444-8444-444444444444';

const datos = {
  empresaId: EMPRESA,
  sedeActivaId: SEDE,
  sedesPermitidas: [SEDE],
  usuarioId: USUARIO,
  soloLectura: false,
};

describe('crearContextoEmpresa', () => {
  it('acepta un contexto válido y respeta la solo lectura pedida', () => {
    const resultado = crearContextoEmpresa(datos);
    expect(resultado.ok && resultado.valor).toMatchObject({
      empresaId: EMPRESA,
      soloLectura: false,
    });
    const lectura = crearContextoEmpresa({ ...datos, soloLectura: true });
    expect(lectura.ok && lectura.valor.soloLectura).toBe(true);
  });

  it('normaliza a minúsculas y quita sedes repetidas', () => {
    const resultado = crearContextoEmpresa({
      ...datos,
      empresaId: EMPRESA.toUpperCase(),
      sedesPermitidas: [SEDE, SEDE.toUpperCase(), OTRA_SEDE],
    });
    expect(resultado.ok && resultado.valor.empresaId).toBe(EMPRESA);
    expect(resultado.ok && resultado.valor.sedesPermitidas).toEqual([SEDE, OTRA_SEDE]);
  });

  it.each([
    ['empresa', { empresaId: 'abc' }],
    ['usuario', { usuarioId: "x' OR 1=1" }],
    ['sede permitida', { sedesPermitidas: [SEDE, '1,2'] }],
    ['empresa vacía', { empresaId: '' }],
  ])('rechaza identificadores inválidos (%s)', (_caso, cambio) => {
    const resultado = crearContextoEmpresa({ ...datos, ...cambio });
    expect(resultado.ok || resultado.error.codigo).toBe('contexto.id_invalido');
  });

  it('rechaza una sede activa que no está entre las permitidas', () => {
    const resultado = crearContextoEmpresa({ ...datos, sedeActivaId: OTRA_SEDE });
    expect(resultado.ok || resultado.error.codigo).toBe('contexto.sede_no_permitida');
  });
});
