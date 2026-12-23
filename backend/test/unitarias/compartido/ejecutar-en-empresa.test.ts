import { describe, expect, it, vi } from 'vitest';
import { crearContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';
import type { ConexionBaseDatos } from '../../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';

const SEDE = '22222222-2222-4222-8222-222222222222';
const contexto = (soloLectura: boolean) => {
  const resultado = crearContextoEmpresa({
    empresaId: '11111111-1111-4111-8111-111111111111',
    sedeActivaId: SEDE,
    sedesPermitidas: [SEDE, '33333333-3333-4333-8333-333333333333'],
    usuarioId: '44444444-4444-4444-8444-444444444444',
    soloLectura,
  });
  if (!resultado.ok) throw new Error('contexto inválido');
  return resultado.valor;
};

function conexionFalsa() {
  const tx = { execute: vi.fn(() => Promise.resolve()) };
  type Transaccion = (trabajo: (t: typeof tx) => Promise<unknown>, opciones?: unknown) => unknown;
  const transaction = vi.fn<Transaccion>((trabajo) => trabajo(tx));
  return { tx, transaction, conexion: { db: { transaction } } as unknown as ConexionBaseDatos };
}

describe('ejecutarEnEmpresa', () => {
  it('fija el contexto antes del trabajo y devuelve su resultado', async () => {
    const { tx, transaction, conexion } = conexionFalsa();
    const orden: string[] = [];
    tx.execute.mockImplementation(() => {
      orden.push('contexto');
      return Promise.resolve();
    });
    const valor = await ejecutarEnEmpresa(conexion, contexto(false), () => {
      orden.push('trabajo');
      return Promise.resolve(42);
    });
    expect(valor).toBe(42);
    expect(orden).toEqual(['contexto', 'trabajo']);
    expect(transaction.mock.calls[0]?.[1]).toBeUndefined();
  });

  it('pasa los valores como parámetros, no concatenados en el SQL', async () => {
    const { tx, conexion } = conexionFalsa();
    await ejecutarEnEmpresa(conexion, contexto(false), () => Promise.resolve());
    const consulta = JSON.stringify(tx.execute.mock.calls[0]);
    expect(consulta).toContain('set_config');
    expect(consulta).toContain(`${SEDE},33333333-3333-4333-8333-333333333333`);
  });

  it('abre la transacción en solo lectura cuando el contexto lo pide', async () => {
    const { transaction, conexion } = conexionFalsa();
    await ejecutarEnEmpresa(conexion, contexto(true), () => Promise.resolve());
    expect(transaction.mock.calls[0]?.[1]).toEqual({
      accessMode: 'read only',
      isolationLevel: 'repeatable read',
    });
  });

  it('propaga el error del trabajo para que la transacción se revierta', async () => {
    const { conexion } = conexionFalsa();
    await expect(
      ejecutarEnEmpresa(conexion, contexto(false), () => Promise.reject(new Error('falló'))),
    ).rejects.toThrow('falló');
  });
});
