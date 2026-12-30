import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { abrirInformes, fechas, OCUPACION, ponerHora } from './datos-informes';

/** De qué días es el informe (#110). */
beforeEach(() => {
  ponerHora();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const elegir = async (texto: string) => {
  await userEvent.selectOptions(await fechas(), texto);
};
const poner = (campo: string, valor: string) => {
  fireEvent.change(screen.getByLabelText(campo), { target: { value: valor } });
  fireEvent.blur(screen.getByLabelText(campo));
};

describe('elegir las fechas', () => {
  it('se aplica al elegir y queda en la dirección', async () => {
    const { de, enrutador } = abrirInformes();
    await elegir('Mes pasado');
    expect((await screen.findAllByText('Del 1 al 30 de noviembre'))[0]).toBeVisible();
    expect(enrutador.state.location.search).toEqual({ periodo: 'mes-pasado' });
    await waitFor(() => {
      expect(de(OCUPACION).at(-1)?.consulta).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
    });
  });

  it('a las 3 a. m. del día 1 «Este mes» sigue siendo el que termina', async () => {
    ponerHora('2027-01-01T03:00:00-05:00');
    const { de } = abrirInformes();
    expect((await screen.findAllByText('Del 1 al 31 de diciembre'))[0]).toBeVisible();
    await waitFor(() => {
      expect(de(OCUPACION)[0]?.consulta).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
    });
  });

  it('con fechas propias parte de las que se veían, avisa y no pide lo que no sirve', async () => {
    const { de } = abrirInformes();
    await elegir('Elegir fechas');
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-12-31');
    await screen.findByText('Lo que ya pasó');
    const pedidas = de(OCUPACION).length;
    poner('Hasta', '2026-11-20');
    expect(
      await screen.findByText('La fecha final debe ser igual o posterior a la inicial.'),
    ).toBeVisible();
    poner('Hasta', '2028-01-01');
    expect(await screen.findByText('Elige hasta un año.')).toBeVisible();
    expect(de(OCUPACION)).toHaveLength(pedidas);
    poner('Hasta', '2026-12-15');
    await waitFor(() => {
      expect(de(OCUPACION).at(-1)?.consulta).toEqual({ desde: '2026-12-01', hasta: '2026-12-15' });
    });
  });

  it('un año se ve por mes, y de ahí se entra a un mes', async () => {
    const { enrutador } = abrirInformes('/informes?periodo=anio');
    expect(await screen.findByRole('heading', { name: 'Mes por mes' })).toBeVisible();
    await userEvent.click(screen.getByText('Ver mes por mes'));
    // En la leyenda y en la lista.
    expect(screen.getAllByText('Incluye días por venir')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Ver febrero' }));
    expect(await screen.findByRole('heading', { name: 'Día por día' })).toBeVisible();
    expect(enrutador.state.location.search).toEqual({
      ...{ periodo: 'elegir', desde: '2026-02-01', hasta: '2026-02-28' },
    });
    expect(screen.getByRole('search', { name: 'Fechas del informe' })).toHaveFocus();
    enrutador.history.back();
    expect(await screen.findByRole('heading', { name: 'Mes por mes' })).toBeVisible();
    expect(await fechas()).toHaveValue('anio');
  });

  it('muchos cambios seguidos piden un solo informe', async () => {
    const { de } = abrirInformes('/informes?periodo=elegir&desde=2026-12-01&hasta=2026-12-02');
    await screen.findByText('Lo que ya pasó');
    const hasta = screen.getByLabelText('Hasta');
    for (let d = 3; d < 30; d++) {
      fireEvent.change(hasta, { target: { value: `2026-12-${String(d).padStart(2, '0')}` } });
    }
    await waitFor(() => {
      expect(de(OCUPACION).at(-1)?.consulta).toEqual({ desde: '2026-12-01', hasta: '2026-12-29' });
    });
    expect(de(OCUPACION)).toHaveLength(2);
  });

  it('si la app quedó abierta desde ayer, vuelve a calcular', async () => {
    const { de } = abrirInformes();
    await screen.findByText('Lo que ya pasó');
    ponerHora('2026-12-31T10:00:00-05:00');
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => {
      expect(de(OCUPACION)).toHaveLength(2);
    });
  });
});
