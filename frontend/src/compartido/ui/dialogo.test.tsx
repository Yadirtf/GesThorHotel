import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Boton } from './boton';
import { Dialogo } from './dialogo';

function Ejemplo({ alCerrar }: { readonly alCerrar: () => void }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Boton
        onClick={() => {
          setAbierto(true);
        }}
      >
        Anular cargo
      </Boton>
      <Dialogo
        abierto={abierto}
        alCerrar={() => {
          alCerrar();
          setAbierto(false);
        }}
        titulo="¿Anular el cargo?"
        descripcion="Se creará un cargo inverso auditado."
        acciones={<Boton variante="peligro">Anular</Boton>}
      />
    </>
  );
}

describe('Dialogo', () => {
  it('se abre como modal con nombre y descripción accesibles', async () => {
    render(<Ejemplo alCerrar={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Anular cargo' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Anular el cargo?' });
    expect(dialogo).toHaveAccessibleDescription('Se creará un cargo inverso auditado.');
    expect(screen.getByRole('button', { name: 'Anular' })).toBeInTheDocument();
  });

  it('el botón Cerrar avisa una sola vez y devuelve el foco a quien lo abrió', async () => {
    const alCerrar = vi.fn();
    render(<Ejemplo alCerrar={alCerrar} />);
    const disparador = screen.getByRole('button', { name: 'Anular cargo' });
    await userEvent.click(disparador);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(alCerrar).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(disparador).toHaveFocus();
  });

  it('se cierra si el navegador lo cierra (Escape)', async () => {
    const alCerrar = vi.fn();
    render(<Ejemplo alCerrar={alCerrar} />);
    await userEvent.click(screen.getByRole('button', { name: 'Anular cargo' }));
    screen.getByRole<HTMLDialogElement>('dialog').close();
    expect(alCerrar).toHaveBeenCalledOnce();
  });

  it('no avisa alCerrar cuando el padre lo cierra por código', () => {
    const alCerrar = vi.fn();
    const { rerender } = render(<Dialogo abierto alCerrar={alCerrar} titulo="Confirmar" />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    rerender(<Dialogo abierto={false} alCerrar={alCerrar} titulo="Confirmar" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(alCerrar).not.toHaveBeenCalled();
  });
});
