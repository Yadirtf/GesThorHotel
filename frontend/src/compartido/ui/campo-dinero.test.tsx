import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { CampoDinero } from './campo-dinero';
import { cifrasPegadas, conMiles, posicionCon } from './dinero-escrito';

function Prueba({ inicial = '' }: { readonly inicial?: string }) {
  const [cifras, setCifras] = useState(inicial);
  return (
    <main>
      <CampoDinero etiqueta="Precio" ayuda="Por noche" cifras={cifras} alCambiar={setCifras} />
    </main>
  );
}
const campo = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Precio' });

describe('CampoDinero', () => {
  it('pone los miles al escribir e ignora lo que no es cifra', async () => {
    const { container } = render(<Prueba />);
    await userEvent.type(campo(), '0a120.000,x');
    expect(campo()).toHaveValue('120.000');
    expect(campo()).toHaveAttribute('inputmode', 'numeric');
    const { violations } = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations).toEqual([]);
  });

  it('al corregir por la mitad el cursor no salta', async () => {
    render(<Prueba inicial="120000" />);
    const usuario = userEvent.setup();
    await usuario.type(campo(), '5', { initialSelectionStart: 1, initialSelectionEnd: 1 });
    expect(campo()).toHaveValue('1.520.000');
    expect(campo().selectionStart).toBe(3);
    // Borrar justo después de un punto: el cursor pasa al otro lado y el siguiente toque borra la cifra.
    campo().setSelectionRange(6, 6);
    await usuario.keyboard('{Backspace}');
    expect(campo()).toHaveValue('1.520.000');
    expect(campo().selectionStart).toBe(5);
    await usuario.keyboard('{Backspace}');
    expect(campo()).toHaveValue('152.000');
  });

  it('pegar reemplaza el valor y descarta los centavos', async () => {
    render(<Prueba inicial="90000" />);
    const usuario = userEvent.setup();
    await usuario.click(campo());
    await usuario.paste('$ 120.000,00 COP');
    expect(campo()).toHaveValue('120.000');
    await usuario.paste('sin números');
    expect(campo()).toHaveValue('120.000');
  });

  it('nunca pasa de nueve cifras', () => {
    expect(cifrasPegadas('1234567890123')).toBe('123456789');
    expect(cifrasPegadas('120000.00')).toBe('120000');
    expect(conMiles('100000000')).toBe('100.000.000');
    expect(posicionCon(99, '1.000')).toBe(0);
  });
});
