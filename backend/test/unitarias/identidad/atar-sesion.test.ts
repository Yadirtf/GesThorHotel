import { describe, expect, it, vi } from 'vitest';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { atarSesion } from '../../../src/modulos/identidad/infraestructura/atar-sesion';

describe('atar la sesión al dispositivo compartido', () => {
  it('solo si se abrió una y el navegador es un dispositivo', async () => {
    const execute = vi.fn(() => Promise.resolve({ rows: [] }));
    const tx = { execute } as unknown as Transaccion;
    await atarSesion(tx, null, 'cookie');
    await atarSesion(tx, 'sesion', null);
    expect(execute).not.toHaveBeenCalled();
    await atarSesion(tx, 'sesion', 'cookie-secreta');
    expect(execute).toHaveBeenCalledOnce();
    // A la base va la huella, nunca la cookie.
    expect(JSON.stringify(execute.mock.calls)).not.toContain('cookie-secreta');
  });
});
