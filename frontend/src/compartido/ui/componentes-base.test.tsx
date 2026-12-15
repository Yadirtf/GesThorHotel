import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Boton } from './boton';
import { cn } from './cn';
import { InsigniaEstado } from './insignia-estado';
import { Tarjeta } from './tarjeta';

describe('componentes base de UI', () => {
  it('cn resuelve conflictos de Tailwind dejando la última clase', () => {
    expect(cn('p-2', false, 'p-4')).toBe('p-4');
  });

  it('Boton es de tipo button por defecto y responde al clic', async () => {
    const alHacerClic = vi.fn();
    render(<Boton onClick={alHacerClic}>Guardar</Boton>);

    const boton = screen.getByRole('button', { name: 'Guardar' });
    expect(boton).toHaveAttribute('type', 'button');
    await userEvent.click(boton);
    expect(alHacerClic).toHaveBeenCalledOnce();
  });

  it('Boton secundario aplica su variante', () => {
    render(<Boton variante="secundario">Cancelar</Boton>);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveClass('border');
  });

  it('Tarjeta renderiza una sección con su contenido', () => {
    render(<Tarjeta aria-label="Resumen">Contenido</Tarjeta>);
    expect(screen.getByRole('region', { name: 'Resumen' })).toHaveTextContent('Contenido');
  });

  it('InsigniaEstado muestra el texto y un icono decorativo oculto', () => {
    const { container } = render(<InsigniaEstado tono="peligro">Caído</InsigniaEstado>);
    expect(screen.getByText('Caído')).toBeInTheDocument();
    expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('Boton cargando avisa que está ocupado sin perder el foco', () => {
    render(<Boton cargando>Guardando…</Boton>);
    const boton = screen.getByRole('button', { name: 'Guardando…' });
    expect(boton).toHaveAttribute('aria-busy', 'true');
    expect(boton).toHaveAttribute('aria-disabled', 'true');
    expect(boton).toBeEnabled();
  });

  it('Boton cargando no llama a onClick ni envía el formulario', async () => {
    const alTocar = vi.fn();
    const alEnviar = vi.fn((e: { preventDefault: () => void }) => {
      e.preventDefault();
    });
    render(
      <form onSubmit={alEnviar}>
        <Boton type="submit" cargando aria-disabled={false} onClick={alTocar}>
          Cobrar
        </Boton>
      </form>,
    );
    const boton = screen.getByRole('button', { name: 'Cobrar' });
    expect(boton).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(boton);
    expect(alTocar).not.toHaveBeenCalled();
    expect(alEnviar).not.toHaveBeenCalled();
  });

  it('Boton sin cargar llama a onClick', async () => {
    const alTocar = vi.fn();
    render(<Boton onClick={alTocar}>Guardar</Boton>);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(alTocar).toHaveBeenCalledOnce();
  });
});
