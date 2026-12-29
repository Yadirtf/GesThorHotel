import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RejillaOpciones } from './rejilla-opciones';

const opcion = (n: number) => ({
  ...{ valor: String(n), texto: String(n), descripcion: 'Doble, lista' },
});
const DOBLES = {
  ...{ clave: 'a', titulo: 'Doble', dato: '$ 180.000' },
  opciones: Array.from({ length: 11 }, (_, i) => opcion(201 + i)),
};
const SENCILLAS = { clave: 'b', titulo: 'Sencilla', opciones: [opcion(301)] };
const pintar = (elegida: string | null = null, completa = false) => {
  const alElegir = vi.fn();
  render(
    <RejillaOpciones
      titulo="¿Qué habitación?"
      grupos={[DOBLES, SENCILLAS]}
      {...{ elegida, completa, alElegir }}
    />,
  );
  return alElegir;
};

afterEach(cleanup);

describe('RejillaOpciones', () => {
  it('es una sola pregunta, y cada opción se entiende sin ver el grupo', async () => {
    const alElegir = pintar();
    expect(screen.getByRole('group', { name: /¿Qué habitación\?/ })).toBeVisible();
    const radios = screen.getAllByRole('radio');
    expect(new Set(radios.map((r) => r.getAttribute('name'))).size).toBe(1);
    await userEvent.click(screen.getByRole('radio', { name: '301, Doble, lista' }));
    expect(alElegir).toHaveBeenCalledExactlyOnceWith('301');
  });

  it('muestra nueve por grupo; las demás se abren y se cierran sin perder el foco', async () => {
    pintar();
    expect(screen.getAllByRole('radio')).toHaveLength(10);
    await userEvent.click(screen.getByRole('button', { name: 'Ver las 11 de Doble' }));
    expect(screen.getAllByRole('radio')).toHaveLength(12);
    const menos = screen.getByRole('button', { name: 'Ver menos de Doble' });
    expect(menos).toHaveFocus();
    await userEvent.click(menos);
    expect(screen.getAllByRole('radio')).toHaveLength(10);
  });

  it('la elegida siempre está a la vista, y completa no pliega ninguna', () => {
    pintar('211');
    expect(screen.getByRole('radio', { name: /^211/ })).toBeChecked();
    cleanup();
    pintar(null, true);
    expect(screen.getAllByRole('radio')).toHaveLength(12);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
