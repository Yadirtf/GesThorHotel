import { describe, expect, it } from 'vitest';
import type { TransaccionAbierta } from '../../../src/compartido/aplicacion/puertos/transaccion-abierta';
import { sedeVendiblePg } from '../../../src/modulos/empresas/infraestructura/sede-vendible-pg';

const con = (rows: object[]) =>
  ({ execute: () => Promise.resolve({ rows }) }) as unknown as TransaccionAbierta;

describe('retener la sede al vender', () => {
  it('sin fila activa no se vende: está desactivada o no es la de la petición', async () => {
    expect(await sedeVendiblePg.retenerActiva(con([{}]))).toBe(true);
    expect(await sedeVendiblePg.retenerActiva(con([]))).toBe(false);
  });
});
