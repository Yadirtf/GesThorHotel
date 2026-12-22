import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Contador } from './contador';
import { enfocarPrimerError } from './enfocar-error';
import { GrupoCampos } from './grupo-campos';
import { CasillaFicha, FichaBoton, RejillaFichas } from './rejilla-fichas';

function ConEstado() {
  const [cantidad, setCantidad] = useState(0);
  return <Contador etiqueta="Doble" cantidad={cantidad} maximo={2} alCambiar={setCantidad} />;
}

describe('Contador', () => {
  it('sube y baja entre sus límites y anuncia el valor', async () => {
    render(<ConEstado />);
    const usuario = userEvent.setup();
    const mas = screen.getByRole('button', { name: 'Agregar: Doble' });
    const menos = screen.getByRole('button', { name: 'Quitar: Doble' });
    await usuario.click(menos);
    expect(screen.getByRole('status')).toHaveTextContent('0');
    await usuario.tripleClick(mas);
    expect(screen.getByRole('status')).toHaveTextContent('2');
    expect(mas).toHaveAttribute('aria-disabled', 'true');
    expect(mas).toHaveFocus();
  });
});

describe('fichas y grupos', () => {
  it('la ficha se toca entera y un grupo con error toma el foco', async () => {
    const abrir = vi.fn();
    const { container } = render(
      <main>
        <RejillaFichas etiqueta="Habitaciones">
          <FichaBoton titulo="101" detalle="Doble" onClick={abrir} />
        </RejillaFichas>
        <form>
          <GrupoCampos titulo="¿Qué camas tiene?" ayuda="Cuéntalas todas" error="Agrega una cama">
            <Contador etiqueta="Doble" cantidad={1} maximo={10} alCambiar={abrir} />
            <RejillaFichas etiqueta="Incluye">
              <CasillaFicha etiqueta="Televisor" />
            </RejillaFichas>
          </GrupoCampos>
        </form>
      </main>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: /101/ }));
    expect(abrir).toHaveBeenCalledOnce();
    enfocarPrimerError(container.querySelector('form'));
    await vi.waitFor(() => {
      expect(screen.getByRole('group', { name: '¿Qué camas tiene?' })).toHaveFocus();
    });
    const { violations } = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations.map((v) => v.id)).toEqual([]);
  });
});
