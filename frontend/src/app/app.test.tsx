import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const respuestaSalud = {
  estado: 'ok',
  version: '0.1.0',
  dependencias: [{ nombre: 'base-de-datos', estado: 'ok' }],
  fecha: '2026-12-06T12:00:00.000Z',
};

describe('App', () => {
  it('compone proveedores y enrutador, y consulta la salud del backend', async () => {
    // Al abrir, la app intenta recuperar la sesión (sin cookie: 401) y consulta la salud.
    const fetchSimulado = vi.fn<typeof fetch>((url) =>
      Promise.resolve(
        (typeof url === 'string' ? url : '').endsWith('/sesion/renovar')
          ? Response.json(
              { estado: 401, mensaje: 'Sin sesión', codigo: 'sesion.invalida' },
              { status: 401 },
            )
          : Response.json(respuestaSalud),
      ),
    );
    vi.stubGlobal('fetch', fetchSimulado);
    const { App } = await import('./app');

    render(<App />);

    expect(
      await screen.findByRole('heading', { level: 1, name: /sin reservas cruzadas/ }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Operativo')).toBeInTheDocument();
    expect(fetchSimulado).toHaveBeenCalledWith(
      'http://api.prueba.local/api/v1/salud',
      expect.anything(),
    );
  });

  it('muestra un error claro si falta la configuración', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_API_URL', '');
    const { App } = await import('./app');

    render(<App />);

    expect(screen.getByRole('alert')).toHaveTextContent(/VITE_API_URL/);
    vi.unstubAllEnvs();
  });
});
