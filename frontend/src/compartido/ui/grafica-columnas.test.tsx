import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { expect, it } from 'vitest';

import { GraficaColumnas } from './grafica-columnas';

const columna = (
  clave: string,
  parte: number,
  entero = 10,
  tramo: 'pasado' | 'con-por-venir' | 'por-venir' = 'pasado',
) => ({
  ...{ clave, parte, entero, tramo },
});

it('dibuja cada parte, deja un hueco sin datos y distingue lo que falta sin depender del color', async () => {
  const columnas = [
    columna('a', 5),
    columna('b', 0),
    columna('c', 0, 0),
    columna('d', 12, 10, 'por-venir'),
  ];
  const { container } = render(<GraficaColumnas {...{ columnas, primera: '1', ultima: '4' }} />);
  const barras = [...container.querySelectorAll('rect')];
  // El cero se ve como una línea; lo que pasa del todo no se sale.
  expect(barras.map((b) => b.getAttribute('height'))).toEqual(['50', '1', '100']);
  expect(barras[2]).toHaveClass('stroke-primario');
  expect(screen.getByText('Ya vendido')).toBeInTheDocument();
  expect(container.querySelector('[style]')).toBeNull();
  const reglas = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
  expect((await axe.run(container, reglas)).violations).toEqual([]);
});
