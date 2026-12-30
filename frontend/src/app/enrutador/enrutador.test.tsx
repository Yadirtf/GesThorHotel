import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { crearAlmacenVisita } from '@/compartido/infraestructura/http/almacen-visita';
import { crearAlmacenSedeActiva } from '@/compartido/infraestructura/http/sede-activa';
import { crearAlmacenTokenAcceso } from '@/compartido/infraestructura/http/token-acceso';
import { fallo } from '@gesthor/dominio';

import { componerProveedores } from '../composicion/componer-proveedores';
import { funcionalidadesRegistradas } from '../composicion/funcionalidades-registradas';
import { crearEnrutador, ProveedorEnrutador } from './enrutador';

function renderizarEn(ruta: string, estado?: { identificador?: string }) {
  const historial = createMemoryHistory({ initialEntries: ['/'] });
  historial.replace(ruta, estado);
  const enrutador = crearEnrutador(historial);
  const ProveedorFuncionalidades = componerProveedores(funcionalidadesRegistradas, {
    clienteHttp: {
      obtener: () => Promise.resolve(fallo({ tipo: 'red' as const })),
      enviar: () => Promise.resolve(fallo({ tipo: 'red' as const })),
      reemplazar: () => Promise.resolve(fallo({ tipo: 'red' as const })),
      actualizar: () => Promise.resolve(fallo({ tipo: 'red' as const })),
      eliminar: () => Promise.resolve(fallo({ tipo: 'red' as const })),
    },
    tokenAcceso: crearAlmacenTokenAcceso(),
    sedeActiva: crearAlmacenSedeActiva(null),
    visita: crearAlmacenVisita(),
    retoHumano: null,
    abrirSocket: null,
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ProveedorFuncionalidades>
        <ProveedorEnrutador enrutador={enrutador} />
      </ProveedorFuncionalidades>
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
    expect(await screen.findByText(/No pudimos conectar con el servicio/)).toBeInTheDocument();
  });

  it('desde el inicio lleva al registro del hotel', async () => {
    renderizarEn('/');

    await userEvent.click(await screen.findByRole('link', { name: 'Registra tu hotel' }));
    expect(await screen.findByRole('heading', { name: 'Registra tu hotel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registrar mi hotel' })).toBeEnabled();
  });

  it('desde el inicio lleva a entrar, y de ahí al registro', async () => {
    renderizarEn('/');

    await userEvent.click(await screen.findByRole('link', { name: 'Ya tengo cuenta: entrar' }));
    expect(await screen.findByRole('heading', { name: 'Entra a tu hotel' })).toBeInTheDocument();
    // En la página de entrar, la barra superior no ofrece un enlace a sí misma.
    expect(screen.queryByRole('link', { name: 'Entrar' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Regístralo gratis' }));
    expect(await screen.findByRole('heading', { name: 'Registra tu hotel' })).toBeInTheDocument();
  });

  it('el correo que trae el registro llega por el historial, no por la URL', async () => {
    renderizarEn('/entrar', { identificador: 'ana@hotel.co' });
    expect(await screen.findByRole('textbox', { name: /Correo/ })).toHaveValue('ana@hotel.co');
  });

  it('el usuario que trae una invitación también llega por el historial', async () => {
    renderizarEn('/entrar', { identificador: 'ana.centro' });
    expect(await screen.findByRole('textbox', { name: /Correo/ })).toHaveValue('ana.centro');
  });

  it('sin sesión, Tu equipo y elegir sede llevan a entrar', async () => {
    renderizarEn('/equipo');
    expect(await screen.findByRole('heading', { name: 'Entra a tu hotel' })).toBeInTheDocument();
  });

  it('elegir sede sin sesión lleva a entrar', async () => {
    renderizarEn('/sede?volver=%2F%2Fevil.co');
    expect(await screen.findByRole('heading', { name: 'Entra a tu hotel' })).toBeInTheDocument();
  });

  it('un enlace de invitación sin token dice que está incompleto', async () => {
    renderizarEn('/invitacion');
    expect(
      await screen.findByRole('heading', { name: 'Este enlace está incompleto' }),
    ).toBeInTheDocument();
  });

  it('un correo inválido en el historial, o uno puesto en la URL, se ignora', async () => {
    renderizarEn('/entrar', { identificador: '<script>' });
    expect(await screen.findByRole('textbox', { name: /Correo/ })).toHaveValue('');
  });

  it('un ?correo= en la URL no rellena nada', async () => {
    renderizarEn('/entrar?correo=ana%40hotel.co');
    expect(await screen.findByRole('textbox', { name: /Correo/ })).toHaveValue('');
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

  it('arranca con el tema del sistema y alterna el modo oscuro', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
    renderizarEn('/');

    const boton = await screen.findByRole('button', { name: 'Modo oscuro' });
    expect(boton).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.dataset['tema']).toBe('oscuro');
    await userEvent.click(boton);
    expect(document.documentElement.dataset['tema']).toBe('claro');
  });

  it('sin matchMedia arranca en claro', async () => {
    renderizarEn('/');
    expect(await screen.findByRole('button', { name: 'Modo oscuro' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
