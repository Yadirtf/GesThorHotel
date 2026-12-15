import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { EventosReto, RetoHumano } from '../dominio/reto-humano';
import { CasillaReto } from './casilla-reto';

function montarCasilla() {
  const montajes: EventosReto[] = [];
  const reto: RetoHumano = {
    montar: (_c, _o, eventos) => {
      montajes.push(eventos);
      return () => undefined;
    },
  };
  const alCambiar = vi.fn<(token: string | null) => void>();
  render(<CasillaReto reto={reto} accion="registro" alCambiar={alCambiar} />);
  return { montajes, alCambiar, usuario: userEvent.setup() };
}

describe('CasillaReto', () => {
  it('si el script no carga culpa a la conexión y deja reintentar', async () => {
    const { montajes, alCambiar, usuario } = montarCasilla();
    act(() => {
      montajes.at(-1)?.alFallar({ tipo: 'carga' });
    });
    expect(screen.getByText('No pudimos cargar la verificación')).toBeInTheDocument();
    expect(screen.getByText(/Revisa tu conexión a internet/)).toBeInTheDocument();
    expect(alCambiar).toHaveBeenLastCalledWith(null);
    await usuario.click(screen.getByRole('button', { name: 'Reintentar la verificación' }));
    expect(montajes).toHaveLength(2);
  });

  it('si Cloudflare rechaza el reto no culpa a la conexión, muestra el código y se quita al resolverse', () => {
    const { montajes, alCambiar } = montarCasilla();
    act(() => {
      montajes.at(-1)?.alFallar({ tipo: 'rechazo', codigo: '300010' });
    });
    expect(screen.getByText('Cloudflare no pudo confirmar la verificación')).toBeInTheDocument();
    expect(screen.getByText('Código de Cloudflare: 300010')).toBeInTheDocument();
    expect(screen.queryByText(/Revisa tu conexión/)).not.toBeInTheDocument();
    // Turnstile reintenta solo: si luego entrega el token, el aviso sobra.
    act(() => {
      montajes.at(-1)?.alResolver('token-1');
    });
    expect(
      screen.queryByText('Cloudflare no pudo confirmar la verificación'),
    ).not.toBeInTheDocument();
    expect(alCambiar).toHaveBeenLastCalledWith('token-1');
  });

  it('sin código de Cloudflare no muestra una línea vacía', () => {
    const { montajes } = montarCasilla();
    act(() => {
      montajes.at(-1)?.alFallar({ tipo: 'rechazo', codigo: undefined });
    });
    expect(screen.queryByText(/Código de Cloudflare/)).not.toBeInTheDocument();
  });
});
