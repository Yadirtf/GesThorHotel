import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { CampoArchivo } from './campo-archivo';

const archivo = new File(['x'], 'lista.xlsx');
const montar = (ocupado = false) => {
  const alElegir = vi.fn();
  render(
    <main>
      <CampoArchivo
        etiqueta="Elegir archivo"
        ayuda="Hasta 500."
        textoOcupado="Leyendo…"
        acepta=".xlsx"
        ocupado={ocupado}
        alElegir={alElegir}
      />
    </main>,
  );
  return alElegir;
};

describe('CampoArchivo', () => {
  it('entrega el archivo, también el mismo dos veces, y es accesible', async () => {
    const alElegir = montar();
    const campo = screen.getByLabelText('Elegir archivo');
    expect(campo).toHaveAccessibleDescription('Hasta 500.');
    await userEvent.upload(campo, archivo);
    await userEvent.upload(campo, archivo);
    expect(alElegir.mock.calls).toEqual([[archivo], [archivo]]);
    const { violations } = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations).toEqual([]);
  });

  it('recibe uno soltado encima sin que el navegador lo abra', () => {
    const alElegir = montar();
    const zona = screen.getByText('Elegir archivo').parentElement as HTMLElement;
    fireEvent.dragOver(zona);
    fireEvent.dragLeave(zona);
    const soltar = createEvent.drop(zona, { dataTransfer: { files: [archivo] } });
    fireEvent(zona, soltar);
    expect(soltar.defaultPrevented).toBe(true);
    expect(alElegir).toHaveBeenCalledWith(archivo);
  });

  it('ocupado no recibe otro', () => {
    const alElegir = montar(true);
    fireEvent.change(screen.getByLabelText('Leyendo…'), { target: { files: [archivo] } });
    expect(alElegir).not.toHaveBeenCalled();
  });
});
