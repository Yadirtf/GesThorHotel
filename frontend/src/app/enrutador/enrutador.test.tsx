import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fallo } from '@/compartido/dominio/resultado';

import { ProveedorDependencias } from '../proveedores/proveedor-dependencias';
import { crearEnrutador, ProveedorEnrutador } from './enrutador';

function renderizarEn(ruta: string) {
  const enrutador = crearEnrutador(createMemoryHistory({ initialEntries: [ruta] }));
  const dependencias = {
    consultarEstadoServicio: () =>
      Promise.resolve(fallo({ codigo: 'servicio-inalcanzable' as const, mensaje: 'Sin conexión' })),
  };
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ProveedorDependencias dependencias={dependencias}>
        <ProveedorEnrutador enrutador={enrutador} />
      </ProveedorDependencias>
    </QueryClientProvider>,
  );
}

describe('enrutador', () => {
  it('muestra la página no encontrada para rutas desconocidas y permite volver', async () => {
    renderizarEn('/ruta-que-no-existe');

    expect(
      await screen.findByRole('heading', { name: 'Página no encontrada' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Volver al inicio' }));
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument();
  });

  it('alterna el modo guiado en el documento', async () => {
    renderizarEn('/');

    const boton = await screen.findByRole('button', { name: 'Modo guiado' });
    expect(document.documentElement.dataset['densidad']).toBe('estandar');
    await userEvent.click(boton);
    expect(boton).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.dataset['densidad']).toBe('guiada');
    await userEvent.click(boton);
    expect(document.documentElement.dataset['densidad']).toBe('estandar');
  });
});
