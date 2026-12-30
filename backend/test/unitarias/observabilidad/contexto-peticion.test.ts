import { describe, expect, it } from 'vitest';
import {
  anotarEmpresa,
  anotarSoporte,
  camposDeContexto,
  contextoActual,
  ejecutarConContexto,
} from '../../../src/compartido/infraestructura/observabilidad/contexto-peticion';
import {
  idCliente,
  nuevoIdPeticion,
} from '../../../src/compartido/infraestructura/observabilidad/id-peticion';

const UUID = /^[0-9a-f-]{36}$/;

describe('id de petición', () => {
  it('el servidor genera uno distinto cada vez', () => {
    expect(nuevoIdPeticion()).toMatch(UUID);
    expect(nuevoIdPeticion()).not.toBe(nuevoIdPeticion());
  });

  it('guarda el id del cliente solo si es seguro', () => {
    expect(idCliente('abc-12345-XYZ')).toBe('abc-12345-XYZ');
    expect(idCliente(['abcdefgh-1', 'otro'])).toBe('abcdefgh-1');
  });

  it.each([
    undefined,
    '',
    'corto',
    'a'.repeat(65),
    'id con espacios',
    'x"}\n{"empresa_id":"falsa"',
  ])('descarta el id del cliente si no es seguro (%j)', (cabecera) => {
    expect(idCliente(cabecera)).toBeUndefined();
  });
});

describe('contexto de la petición', () => {
  it('lleva id, empresa y sede a los campos de log dentro de la petición', async () => {
    const contexto = { idPeticion: 'peticion-1', idCliente: 'frontend-1' };
    const campos = await ejecutarConContexto(contexto, async () => {
      await Promise.resolve();
      anotarEmpresa('empresa-a', 'sede-1');
      return camposDeContexto(contextoActual());
    });
    expect(campos).toEqual({
      id_peticion: 'peticion-1',
      id_cliente: 'frontend-1',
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

describe('una petición de soporte', () => {
  it('sin contexto no sigue: podría escribir y ver huéspedes', () => {
    expect(() => anotarSoporte('acceso')).toThrow('necesita el contexto');
  });
});
