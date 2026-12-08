import { describe, expect, it } from 'vitest';
import {
  anotarEmpresa,
  camposDeContexto,
  contextoActual,
  ejecutarConContexto,
} from '../../../src/compartido/infraestructura/observabilidad/contexto-peticion';
import { obtenerIdPeticion } from '../../../src/compartido/infraestructura/observabilidad/id-peticion';

const UUID = /^[0-9a-f-]{36}$/;

describe('obtenerIdPeticion', () => {
  it('reutiliza un id seguro que llega en la cabecera', () => {
    expect(obtenerIdPeticion('abc-12345-XYZ')).toBe('abc-12345-XYZ');
    expect(obtenerIdPeticion(['abcdefgh-1', 'otro'])).toBe('abcdefgh-1');
  });

  it.each([
    undefined,
    '',
    'corto',
    'a'.repeat(65),
    'id con espacios',
    'x"}\n{"empresa_id":"falsa"',
  ])('crea uno nuevo si la cabecera no es segura (%j)', (cabecera) => {
    expect(obtenerIdPeticion(cabecera)).toMatch(UUID);
  });
});

describe('contexto de la petición', () => {
  it('lleva id, empresa y sede a los campos de log dentro de la petición', async () => {
    const campos = await ejecutarConContexto({ idPeticion: 'peticion-1' }, async () => {
      await Promise.resolve();
      anotarEmpresa('empresa-a', 'sede-1');
      return camposDeContexto(contextoActual());
    });
    expect(campos).toEqual({
      id_peticion: 'peticion-1',
      empresa_id: 'empresa-a',
      sede_id: 'sede-1',
    });
  });

  it('cada petición tiene su propio contexto', async () => {
    const [a, b] = await Promise.all([
      ejecutarConContexto({ idPeticion: 'p-a' }, async () => {
        anotarEmpresa('empresa-a', 'sede-a');
        await new Promise((r) => setTimeout(r, 5));
        return camposDeContexto(contextoActual());
      }),
      ejecutarConContexto({ idPeticion: 'p-b' }, async () => {
        await new Promise((r) => setTimeout(r, 1));
        return camposDeContexto(contextoActual());
      }),
    ]);
    expect(a).toEqual({ id_peticion: 'p-a', empresa_id: 'empresa-a', sede_id: 'sede-a' });
    expect(b).toEqual({ id_peticion: 'p-b' });
  });

  it('fuera de una petición no anota ni agrega campos', () => {
    anotarEmpresa('empresa-a', 'sede-1');
    expect(contextoActual()).toBeUndefined();
    expect(camposDeContexto(undefined)).toEqual({});
  });
});
