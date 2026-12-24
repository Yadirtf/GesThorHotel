import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { AUTORIZAR, conHuespedes, FICHA, LUZ, luz, luzBloqueada, REVELAR } from './datos-huespedes';

const RUTA = `/huespedes/${LUZ}`;
const NUMERO = '1098764321';
const revelado = () => exito({ tipo: 'cc', numero: NUMERO });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Ficha del huésped', () => {
  it('el documento completo se ve solo al pedirlo y se oculta al cambiar de pestaña', async () => {
    const { de } = renderizarApp(RUTA, { ...conHuespedes(), [REVELAR]: revelado });
    const usuario = userEvent.setup();
    expect(await screen.findByText('Cédula de ciudadanía terminada en 4321')).toBeInTheDocument();
    expect(de(REVELAR)).toHaveLength(0);
    await usuario.click(screen.getByRole('button', { name: 'Ver número' }));
    expect(await screen.findByText(NUMERO)).toBeInTheDocument();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => {
      expect(screen.queryByText(NUMERO)).not.toBeInTheDocument();
    });
    await usuario.click(screen.getByRole('button', { name: 'Ver número' }));
    expect(await screen.findByText(NUMERO)).toBeInTheDocument();
    expect(de(REVELAR)).toHaveLength(2);
  });

  it('registrar que la retira pide cómo lo pidió y deja la ficha bloqueada', async () => {
    let ficha: object = luz;
    const { de } = renderizarApp(RUTA, {
      ...conHuespedes(),
      [FICHA]: () => exito(ficha),
      [AUTORIZAR]: () => {
        ficha = luzBloqueada;
        return exito(luzBloqueada);
      },
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Registrar que la retira' }));
    const dialogo = within(screen.getByRole('dialog'));
    await usuario.click(dialogo.getByRole('button', { name: 'Retirar autorización' }));
    expect(dialogo.getByText('Elige cómo te lo pidió.')).toBeInTheDocument();
    await waitFor(() => {
      expect(dialogo.getByRole('group')).toHaveFocus();
    });
    await usuario.click(dialogo.getByRole('radio', { name: 'Por teléfono' }));
    await usuario.click(dialogo.getByRole('button', { name: 'Retirar autorización' }));
    expect(await screen.findByText('Registramos que retiró su autorización')).toBeInTheDocument();
    expect(screen.getByText('Retiró su autorización')).toBeInTheDocument();
    expect(de(AUTORIZAR)[0]?.cuerpo).toEqual({ decision: 'revocada', canal: 'telefono' });
    expect(screen.queryByRole('button', { name: 'Ver número' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Corregir datos' })).not.toBeInTheDocument();
  });

  it('una ficha bloqueada vuelve a servir cuando autoriza otra vez', async () => {
    let ficha: object = luzBloqueada;
    const { de } = renderizarApp(RUTA, {
      ...conHuespedes(),
      [FICHA]: () => exito(ficha),
      [AUTORIZAR]: () => {
        ficha = luz;
        return exito(luz);
      },
    });
    const usuario = userEvent.setup();
    await usuario.click(
      await screen.findByRole('button', { name: 'Registrar nueva autorización' }),
    );
    await usuario.click(await screen.findByRole('radio', { name: 'En persona' }));
    await usuario.click(screen.getByRole('checkbox'));
    await usuario.click(screen.getByRole('button', { name: 'Guardar autorización' }));
    expect(await screen.findByRole('link', { name: 'Corregir datos' })).toBeInTheDocument();
    expect(de(AUTORIZAR)[0]?.cuerpo).toEqual({
      decision: 'otorgada',
      previa: 2,
      canal: 'presencial',
      versionTexto: '2026-12-25',
      responsable: 1,
    });
  });

  it('una ficha que no existe invita a buscar', async () => {
    renderizarApp(RUTA, { ...conHuespedes(), [FICHA]: () => error(404, 'huesped.no_encontrado') });
    expect(await screen.findByText('No encontramos esa ficha')).toBeInTheDocument();
  });
});
