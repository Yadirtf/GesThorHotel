import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { conHuespedes, CORREGIR, FICHA, LUZ, luz, luzBloqueada } from './datos-huespedes';

const RUTA = `/huespedes/${LUZ}`;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Corregir huésped', () => {
  it('envía solo lo que cambió y no trae el documento guardado', async () => {
    const { de } = renderizarApp(`${RUTA}/corregir`, {
      ...conHuespedes(),
      [CORREGIR]: () => exito({ ...luz, nombres: 'Luz María', version: 2 }),
    });
    const usuario = userEvent.setup();
    const nombres = await screen.findByLabelText('Nombres');
    expect(screen.queryByLabelText('Número de documento')).not.toBeInTheDocument();
    await usuario.clear(nombres);
    await usuario.type(nombres, 'Luz María');
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Guardamos los cambios')).toBeInTheDocument();
    expect(de(CORREGIR)[0]?.cuerpo).toEqual({ version: 1, nombres: 'Luz María' });
  });

  it('avisa antes de perder lo escrito', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderizarApp(`${RUTA}/corregir`, conHuespedes());
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText('Nombres'), ' X');
    await usuario.click(screen.getByRole('link', { name: 'Volver a la ficha' }));
    expect(confirmar).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Nombres')).toHaveValue('Luz Marina X');
  });

  it('una ficha bloqueada no se corrige', async () => {
    renderizarApp(`${RUTA}/corregir`, {
      ...conHuespedes(),
      [FICHA]: () => exito(luzBloqueada),
    });
    expect(await screen.findByText('Esta ficha está bloqueada')).toBeInTheDocument();
  });

  it('si alguien la cambió entretanto, conserva lo escrito y no pisa lo del otro', async () => {
    let ficha = luz;
    const { de } = renderizarApp(`${RUTA}/corregir`, {
      ...conHuespedes(),
      [FICHA]: () => exito(ficha),
      [CORREGIR]: (cuerpo) => {
        if ((cuerpo as { version: number }).version === 2) return exito({ ...ficha, version: 3 });
        ficha = { ...luz, telefono: '+573109999999', version: 2 };
        return error(409, 'huesped.version_vieja');
      },
    });
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText('Nombres'), ' X');
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Alguien más cambió esta ficha')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombres')).toHaveValue('Luz Marina X');
    await waitFor(() => {
      expect(de(FICHA)).toHaveLength(2);
    });
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Guardamos los cambios')).toBeInTheDocument();
    expect(de(CORREGIR).at(-1)?.cuerpo).toEqual({ version: 2, nombres: 'Luz Marina X' });
  });

  it('cambiar el documento tiene vuelta atrás y no se guarda vacío', async () => {
    const { de } = renderizarApp(`${RUTA}/corregir`, conHuespedes());
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Cambiar documento' }));
    expect(screen.getByLabelText('Tipo de documento')).toHaveFocus();
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(
      await screen.findByText('Escribe el número nuevo o deja el que tenía.'),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Dejar el que tenía' }));
    expect(screen.queryByLabelText('Número de documento')).not.toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('link', { name: 'Corregir datos' })).toBeInTheDocument();
    expect(screen.queryByText('Guardamos los cambios')).not.toBeInTheDocument();
    expect(de(CORREGIR)).toHaveLength(0);
  });
});
