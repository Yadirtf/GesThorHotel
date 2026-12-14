import { describe, expect, it } from 'vitest';
import { RegistroNoncesEnMemoria } from '../src/index.js';

describe('RegistroNoncesEnMemoria', () => {
  it('acepta un nonce nuevo y rechaza su repetición mientras no venza', async () => {
    const registro = new RegistroNoncesEnMemoria();
    expect(await registro.registrarSiNuevo('n1', 100, 0)).toBe(true);
    expect(await registro.registrarSiNuevo('n1', 100, 50)).toBe(false);
  });

  it('olvida el nonce cuando vence', async () => {
    const registro = new RegistroNoncesEnMemoria();
    await registro.registrarSiNuevo('n1', 100, 0);
    expect(await registro.registrarSiNuevo('n1', 300, 101)).toBe(true);
  });

  it('lleno de nonces vigentes rechaza en vez de olvidar', async () => {
    const registro = new RegistroNoncesEnMemoria(2);
    await registro.registrarSiNuevo('n1', 100, 0);
    await registro.registrarSiNuevo('n2', 100, 0);
    expect(await registro.registrarSiNuevo('n3', 100, 0)).toBe(false);
    expect(await registro.registrarSiNuevo('n3', 200, 101)).toBe(true);
  });
});
