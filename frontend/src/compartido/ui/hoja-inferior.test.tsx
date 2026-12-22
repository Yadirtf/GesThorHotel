import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Boton } from './boton';
import { HojaInferior } from './hoja-inferior';

function Ejemplo() {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Boton
        onClick={() => {
          setAbierto(true);
        }}
      >
        Abrir
      </Boton>
      <HojaInferior
        abierto={abierto}
        alCerrar={() => {
          setAbierto(false);
        }}
        titulo="Opciones"
      >
        <button type="button">Una opción</button>
      </HojaInferior>
    </>
  );
}
const abrir = async () => {
  render(<Ejemplo />);
  await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
  return screen.getByRole('dialog', { name: 'Opciones' });
};

describe('HojaInferior', () => {
  it('cerrada no monta su contenido; abierta es accesible y al cerrar devuelve el foco', async () => {
    render(<Ejemplo />);
    expect(screen.queryByText('Una opción')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const { violations } = await axe.run(screen.getByRole('dialog'), {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByText('Una opción')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir' })).toHaveFocus();
  });

  it('tocar el fondo la cierra, y tocar dentro no', async () => {
    const hoja = await abrir();
    await userEvent.click(screen.getByText('Una opción'));
    expect(hoja).toHaveAttribute('open');
    fireEvent.click(hoja);
    expect(screen.queryByText('Una opción')).not.toBeInTheDocument();
  });
});
