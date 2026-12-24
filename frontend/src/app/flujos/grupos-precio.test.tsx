import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fallo } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { conGrupos, segunPersonas } from './datos-grupos';
import { COTIZAR, MANANA } from './datos-reservas';
import { dia } from './datos-calendario';

const tocar = async (nombre: string) => {
  await userEvent.click(await screen.findByRole('button', { name: nombre }));
};

describe('Precios y fechas de un grupo (#93)', () => {
  it('si no se pudo consultar un precio lo dice, y reservar lleva a reintentar', async () => {
    let falla = true;
    renderizarApp(
      '/reservas/grupos/nuevo',
      conGrupos({
        [COTIZAR]: (c, p, consulta) =>
          falla && Number(consulta?.['personas']) === 2
            ? fallo({ tipo: 'red' })
            : segunPersonas()(c, p, consulta),
      }),
    );
    await tocar('Agregar: Habitaciones, Doble');
    await tocar('Agregar: Habitaciones, Doble');
    expect(await screen.findByText('No pudimos consultar el precio')).toBeInTheDocument();
    expect(screen.getAllByText('Sin precio por ahora').length).toBeGreaterThan(0);
    await tocar('Reservar sin sus datos');
    expect(screen.getByText('Sin datos de quien responde')).toBeInTheDocument();
    await tocar('Reservar el grupo');
    const aviso = screen.getByText('No pudimos consultar algunos precios');
    await waitFor(() => {
      expect(document.activeElement).toContainElement(aviso);
    });
    falla = false;
    await tocar('Reintentar');
    expect(await screen.findByText(/\$\s360\.000/)).toBeInTheDocument();
  });

  it('las fechas dichas en Nueva reserva pasan al grupo', async () => {
    const { enrutador } = renderizarApp('/reservas/nueva', conGrupos());
    const entrada = await screen.findByLabelText('Entrada');
    await userEvent.clear(entrada);
    await userEvent.type(entrada, dia(10));
    expect(screen.getByLabelText('Salida')).not.toHaveValue(MANANA);
    await userEvent.click(screen.getByRole('link', { name: 'Reserva un grupo' }));
    expect(await screen.findByRole('heading', { name: 'Reservar un grupo' })).toBeInTheDocument();
    expect(enrutador.state.location.search).toEqual({});
    expect(screen.getByLabelText('Entrada')).toHaveValue(dia(10));
    expect(screen.getByLabelText('Salida')).toHaveValue(dia(11));
  });
});
