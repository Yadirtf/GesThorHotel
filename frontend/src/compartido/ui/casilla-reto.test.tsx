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

  it('si el navegador no pasa el reto no culpa a la conexión, muestra el código y se quita al resolverse', () => {
    const { montajes, alCambiar } = montarCasilla();
    act(() => {
      montajes.at(-1)?.alFallar({ tipo: 'rechazo', causa: 'navegador', codigo: '300010' });
    });
    expect(screen.getByText('No pudimos comprobar que eres una persona')).toBeInTheDocument();
    expect(screen.getByText(/abre esta página en Chrome/)).toBeInTheDocument();
    expect(screen.getByText(/menciona este código/)).toHaveTextContent('300010');
    expect(screen.queryByText(/conexión/)).not.toBeInTheDocument();
    // Turnstile reintenta solo: si luego entrega el token, el aviso sobra.
    act(() => {
      montajes.at(-1)?.alResolver('token-1');
    });
    expect(screen.queryByText('No pudimos comprobar que eres una persona')).not.toBeInTheDocument();
    expect(alCambiar).toHaveBeenLastCalledWith('token-1');
  });

  it('si la hora del equipo está mal, lo dice', () => {
    const { montajes } = montarCasilla();
    act(() => {
      montajes.at(-1)?.alFallar({ tipo: 'rechazo', causa: 'reloj', codigo: '200100' });
    });
    expect(screen.getByText(/fecha y la hora/)).toBeInTheDocument();
  });

  it('si la falla es nuestra no le pide al usuario cambiar nada, y sin código no muestra la línea', () => {
    const { montajes } = montarCasilla();
    act(() => {
      montajes.at(-1)?.alFallar({ tipo: 'rechazo', causa: 'nuestra', codigo: undefined });
    });
    expect(screen.getByText('La verificación falló por un problema nuestro')).toBeInTheDocument();
    expect(screen.queryByText(/bloqueador|Chrome/)).not.toBeInTheDocument();
    expect(screen.queryByText(/menciona este código/)).not.toBeInTheDocument();
  });
});
