import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@/compartido/dominio/resultado';

import type { ConsultarEstadoServicio } from '../aplicacion/consultar-estado-servicio';
import { erroresEstadoServicio } from '../dominio/error-estado-servicio';
import { ProveedorEstadoServicio } from './contexto-estado-servicio';
import { PanelEstadoServicio } from './panel-estado-servicio';

const estadoConsultado = {
  estado: {
    estado: 'ok' as const,
    version: '0.1.0',
    fecha: new Date('2026-12-06T17:00:00Z'),
    dependencias: [
      { nombre: 'base-de-datos', estado: 'ok' as const },
      { nombre: 'dian', estado: 'no-configurado' as const },
    ],
  },
  resumen: {
    nivel: 'operativo' as const,
    dependenciasCaidas: [],
    dependenciasSinConfigurar: ['dian'],
  },
};
const consultaExitosa = exito(estadoConsultado);

function renderizarPanel(consultar: ConsultarEstadoServicio) {
  const clienteConsultas = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={clienteConsultas}>
      <ProveedorEstadoServicio dependencias={{ consultarEstadoServicio: consultar }}>
        <PanelEstadoServicio />
      </ProveedorEstadoServicio>
    </QueryClientProvider>,
  );
}

describe('PanelEstadoServicio', () => {
  it('muestra el estado operativo, la versión y las dependencias', async () => {
    renderizarPanel(() => Promise.resolve(consultaExitosa));

    expect(screen.getByText('Consultando el estado del servicio…')).toBeInTheDocument();
    expect(await screen.findByText('Operativo')).toBeInTheDocument();
    expect(screen.getByText(/Versión 0\.1\.0/)).toBeInTheDocument();
    const dependencias = screen.getByRole('list', { name: 'Dependencias del servicio' });
    expect(dependencias).toHaveTextContent('base-de-datos');
    expect(dependencias).toHaveTextContent('No configurado');
    expect(screen.getByRole('region', { name: 'Estado del servicio' })).toBeInTheDocument();
  });

  it('muestra el mensaje de error y permite volver a consultar', async () => {
    const consultar = vi
      .fn<ConsultarEstadoServicio>()
      .mockResolvedValueOnce(fallo(erroresEstadoServicio.inalcanzable()))
      .mockResolvedValueOnce(consultaExitosa);
    renderizarPanel(consultar);

    expect(await screen.findByText(/No pudimos conectar con el servicio/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Volver a consultar' }));

    expect(await screen.findByText('Operativo')).toBeInTheDocument();
    expect(consultar).toHaveBeenCalledTimes(2);
  });

  it('indica cuando el servicio no reporta dependencias', async () => {
    renderizarPanel(() =>
      Promise.resolve(
        exito({
          ...estadoConsultado,
          estado: { ...estadoConsultado.estado, dependencias: [] },
        }),
      ),
    );

    expect(await screen.findByText('El servicio no reporta dependencias.')).toBeInTheDocument();
  });

  it('falla con un mensaje claro si no se inyectó el caso de uso', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const clienteConsultas = new QueryClient();

    expect(() =>
      render(
        <QueryClientProvider client={clienteConsultas}>
          <PanelEstadoServicio />
        </QueryClientProvider>,
      ),
    ).toThrow(/Falta <ProveedorEstadoServicio>/);
  });
});
