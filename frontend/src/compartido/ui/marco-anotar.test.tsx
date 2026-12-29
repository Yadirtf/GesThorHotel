import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { MarcoAnotar, type MomentoDeAnotar } from './marco-anotar';

const QUIETO = { abriendo: false, enviando: false, duda: false, faltaCaja: false };
const dibujar = (momento: Partial<MomentoDeAnotar> = {}, terminal = false) => {
  const alEnviar = vi.fn();
  render(
    <MarcoAnotar
      textos={{
        ...{ titulo: 'Registrar pago', deQuien: 'Viajes · Centro', pie: 'Entra a tu caja.' },
        ...{ boton: 'Registrar $ 10', enviando: 'Registrando…' },
      }}
      momento={{ ...QUIETO, ...momento }}
      aviso={null}
      alCerrar={vi.fn()}
      {...{ terminal, alEnviar }}
    >
      <label>
        Cuánto <input />
      </label>
    </MarcoAnotar>,
  );
  return alEnviar;
};

describe('MarcoAnotar', () => {
  it('manda el formulario y no tiene fallas de accesibilidad', async () => {
    const alEnviar = dibujar();
    await userEvent.click(screen.getByRole('button', { name: 'Registrar $ 10' }));
    expect(alEnviar).toHaveBeenCalledOnce();
    const { violations } = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  it('en duda deja fijo lo que ya se mandó y solo reintenta', () => {
    dibujar({ duda: true });
    expect(screen.getByLabelText('Cuánto')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled();
  });

  it('sin caja dice que primero la abre', () => {
    dibujar({ faltaCaja: true });
    expect(screen.getByRole('button', { name: 'Abrir caja y registrar $ 10' })).toBeVisible();
  });

  it('si ya no hay nada que hacer, solo queda volver', () => {
    dibujar({}, true);
    expect(screen.queryByLabelText('Cuánto')).toBeNull();
    expect(screen.queryByRole('button', { name: /Registrar/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Volver' })).toBeEnabled();
  });
});
