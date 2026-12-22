import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo, sumarDias } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import {
  conReservas,
  cotiza,
  COTIZAR,
  familiar,
  HOY,
  reservaDe,
  tipoDe,
  ULTIMAS,
} from './datos-reservas';

describe('Cuando no hay qué ofrecer (#80)', () => {
  it.each([
    ['sin habitaciones', [], 'Aún no hay habitaciones para vender', 'Crear habitaciones'],
    [
      'sin precio',
      [tipoDe({ problema: 'sin-precio', total: null })],
      'Faltan los precios',
      'Poner los precios',
    ],
  ])('%s: lleva a quien puede a arreglarlo', async (_caso, tipos, titulo, enlace) => {
    renderizarApp('/reservas/nueva', {
      ...conReservas('habitaciones.gestionar', 'tarifas.gestionar'),
      [COTIZAR]: cotiza(tipos),
    });
    expect(await screen.findByText(titulo)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: enlace })).toBeInTheDocument();
  });

  it('sin permiso para arreglarlo, dice a quién pedírselo', async () => {
    renderizarApp('/reservas/nueva', { ...conReservas(), [COTIZAR]: cotiza([]) });
    expect(await screen.findByText('Pídele al administrador que las cree.')).toBeInTheDocument();
  });

  it('todo lleno: un toque pasa a otras fechas con las mismas noches', async () => {
    const otra = { entrada: sumarDias(HOY, 4), salida: sumarDias(HOY, 5) };
    const { de } = renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [COTIZAR]: (c, p, consulta) =>
        consulta?.['entrada'] === HOY
          ? cotiza([tipoDe({ libres: 0 })], [otra])(c, p, consulta)
          : cotiza([tipoDe()])(c, p, consulta),
    });
    expect(await screen.findByText('No queda nada en esas fechas')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Del / }));
    expect(screen.getByLabelText('Entrada')).toHaveValue(otra.entrada);
    expect(await screen.findByRole('radio', { name: /Doble/ })).toBeChecked();
    expect(de(COTIZAR).at(-1)?.consulta).toMatchObject(otra);
  });

  it('nadie recibe a tantas personas', async () => {
    renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [COTIZAR]: cotiza([tipoDe({ problema: 'no-caben', total: null })]),
    });
    expect(
      await screen.findByText('Ninguna habitación libre recibe a 2 personas'),
    ).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'No disponibles' })).toHaveTextContent('Caben hasta 2');
  });

  it('si falla la consulta conserva lo elegido y deja reintentar', async () => {
    let falla = true;
    renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [COTIZAR]: (...datos) => (falla ? fallo({ tipo: 'red' }) : cotiza([familiar()])(...datos)),
    });
    expect(await screen.findByText('No pudimos consultar los precios')).toBeInTheDocument();
    // Crear sin nada que elegir dice por qué no sigue, y lleva allí.
    await userEvent.click(screen.getByRole('button', { name: 'Crear reserva' }));
    await waitFor(() => {
      expect(screen.getByRole('group', { name: 'Habitaciones disponibles' })).toHaveFocus();
    });
    expect(
      screen.getByText('Reintenta la consulta para elegir la habitación.'),
    ).toBeInTheDocument();
    falla = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('radio', { name: /Familiar/ })).toBeInTheDocument();
  });
});

describe('Últimas reservas', () => {
  it('pide más por páginas; si la siguiente falla no pierde las que ya están', async () => {
    let falla = true;
    const { de } = renderizarApp('/reservas', {
      ...conReservas(),
      [ULTIMAS]: (_c, _p, consulta) => {
        if (!consulta?.['cursor']) return exito({ reservas: [reservaDe()], siguiente: 'c1' });
        if (falla) return fallo({ tipo: 'red' });
        const vieja = reservaDe({ reservaId: 'r2', numero: 1041, huesped: null, personas: 1 });
        return exito({ reservas: [vieja], siguiente: null });
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Ver más' }));
    expect(await screen.findByText('No pudimos cargar las reservas')).toBeInTheDocument();
    expect(screen.getByText('Luz Marina Pérez')).toBeInTheDocument();
    falla = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText(/Reserva 1041 · Doble · 1 persona$/)).toBeInTheDocument();
    expect(screen.getByText('Sin datos del huésped')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver más' })).not.toBeInTheDocument();
    expect(de(ULTIMAS).at(-1)?.consulta).toEqual({ cursor: 'c1' });
  });
});
