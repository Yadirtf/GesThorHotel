import { describe, expect, it } from 'vitest';

import { leerEntorno } from './entorno';

describe('leerEntorno', () => {
  it('acepta una URL válida y le quita la barra final', () => {
    expect(leerEntorno({ VITE_API_URL: 'https://api.ejemplo.co/' })).toEqual({
      ok: true,
      valor: { urlApi: 'https://api.ejemplo.co' },
    });
  });

  it('explica con claridad cuando falta VITE_API_URL', () => {
    const resultado = leerEntorno({});
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.error).toMatch(/VITE_API_URL/);
  });

  it('rechaza protocolos que no son http(s)', () => {
    const resultado = leerEntorno({ VITE_API_URL: 'ftp://api.ejemplo.co' });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.error).toMatch(/URL http\(s\) válida/);
  });
});
