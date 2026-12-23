import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderizarApp, SIN_SESION } from './app-falsa';

vi.mock('@/app/hoteles/armador', () => ({ ARMADOR_ABIERTO: false, RUTA_ARMADOR: '/arma-tu-plan' }));

describe('El armador de plan cerrado (#77)', () => {
  it('la página no existe para quien adivine la dirección', async () => {
    renderizarApp('/arma-tu-plan?plan=20', SIN_SESION);
    expect(await screen.findByText('Página no encontrada')).toBeInTheDocument();
    expect(screen.queryByText(/cuánto pagarías/)).not.toBeInTheDocument();
  });
});
