import { describe, expect, it } from 'vitest';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { ConteoPasosPg } from '../../../src/modulos/conversion/infraestructura/conteo-pasos-pg';

/** Qué se hace con lo que responde la base (#83); las funciones de la base se prueban en integración. */
const con = (execute: () => Promise<unknown>) =>
  new ConteoPasosPg({
    ejecutar: (_, trabajo) => trabajo({ execute } as unknown as Transaccion),
  });
const falla = (code: string, mensaje = '') => {
  const causa = Object.assign(new Error(mensaje), { code });
  return () => Promise.reject(new Error('consulta', { cause: causa }));
};
const operador = { cuentaId: 'c', empresaId: 'e', sesionId: 's' };

describe('conteo de pasos en la base', () => {
  it('con la fila del día ocupada descarta el paso, sin esperar; otro error no se calla', async () => {
    await expect(con(() => Promise.resolve({ rows: [] })).sumar('armador-precio')).resolves.toBe(
      true,
    );
    await expect(con(falla('55P03')).sumar('armador-precio')).resolves.toBe(false);
    await expect(con(falla('57014')).sumar('armador-precio')).resolves.toBe(false);
    const lenta = falla('57014', 'canceling statement due to statement timeout');
    await expect(con(lenta).sumar('armador-precio')).rejects.toThrow('consulta');
    await expect(con(falla('08006')).sumar('armador-precio')).rejects.toThrow('consulta');
  });

  it('un paso al que nadie llegó sale en cero', async () => {
    const totales = await con(() =>
      Promise.resolve({ rows: [{ paso: 'armador-precio', veces: '12' }] }),
    ).totales(operador, 7);
    if (totales === 'sin-permiso') throw new Error('sin permiso');
    expect(totales['armador-precio']).toBe(12);
    expect(Object.values(totales).filter((v) => v === 0)).toHaveLength(
      Object.keys(totales).length - 1,
    );
  });

  it('una falla de la base no se confunde con falta de permiso', async () => {
    await expect(con(falla('08006')).totales(operador, 7)).rejects.toThrow('consulta');
  });
});
