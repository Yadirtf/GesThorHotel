import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { Aviso } from './aviso';
import { Campo } from './campo';
import { Tabla } from './tabla';

describe('Campo', () => {
  it('asocia etiqueta, ayuda y error, y se marca inválido', () => {
    render(
      <Campo etiqueta="Correo" ayuda="Para enviar la factura" error="Correo inválido" required />,
    );
    const campo = screen.getByRole('textbox', { name: /Correo/ });
    expect(campo).toBeRequired();
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAccessibleDescription('Para enviar la factura Correo inválido');
  });

  it('sin error ni ayuda no agrega descripciones vacías', async () => {
    render(<Campo etiqueta="Nombre" />);
    const campo = screen.getByRole('textbox', { name: 'Nombre' });
    expect(campo).not.toHaveAttribute('aria-describedby');
    expect(campo).not.toHaveAttribute('aria-invalid');
    await userEvent.tab();
    expect(campo).toHaveFocus();
    await userEvent.keyboard('Ana');
    expect(campo).toHaveValue('Ana');
  });
});

describe('Aviso', () => {
  it.each([
    ['peligro', 'alert'],
    ['advertencia', 'alert'],
    ['exito', 'status'],
    ['info', 'status'],
  ] as const)('tono %s usa role="%s"', (tono, rol) => {
    render(<Aviso tono={tono} titulo="Mensaje" />);
    expect(screen.getByRole(rol)).toHaveTextContent('Mensaje');
  });
});

describe('Tabla', () => {
  const columnas = [
    { clave: 'numero', encabezado: 'Número', celda: (f: { n: string }) => f.n },
    { clave: 'total', encabezado: 'Total', celda: () => '$ 120.000', alinear: 'fin' as const },
  ];

  it('es semántica, con encabezados de columna y desplazable con teclado', async () => {
    render(
      <Tabla
        titulo="Folios"
        tituloOculto
        columnas={columnas}
        filas={[{ n: 'A1' }]}
        claveFila={(f) => f.n}
      />,
    );
    expect(screen.getByRole('table', { name: 'Folios' })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')).toHaveLength(2);
    expect(screen.getByRole('columnheader', { name: 'Total' })).toHaveClass('text-right');
    await userEvent.tab();
    expect(screen.getByRole('region', { name: 'Folios' })).toHaveFocus();
  });

  it('muestra un mensaje cuando no hay filas', () => {
    render(
      <Tabla
        titulo="Folios"
        columnas={columnas}
        filas={[]}
        claveFila={() => ''}
        vacia="Sin folios"
      />,
    );
    expect(screen.getByRole('cell', { name: 'Sin folios' })).toHaveAttribute('colspan', '2');
  });
});
