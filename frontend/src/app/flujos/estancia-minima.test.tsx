import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, sumarDias } from '@gesthor/dominio';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';

import { error, renderizarApp } from './app-falsa';
import { DOBLE } from './datos-habitaciones';
import { conReservas, cotiza, COTIZAR, HOY, RESERVAR, tipoDe } from './datos-reservas';
import { conTarifas, FIN_DE_ANO, finDeAno, TARIFAS } from './datos-tarifas';

const TEMPORADA = '/api/v1/temporadas/{temporadaId}';
const minima = () => screen.findByLabelText('Estancia mínima');
const guardar = () => userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
const conMinimo = (cambio: object) =>
  conTarifas({ ...TARIFAS, temporadas: [{ ...finDeAno, ...cambio }] });

describe('Estancia mínima de una temporada (#79)', () => {
  it('se elige, dice a quién se le exige y manda solo eso', async () => {
    const { de } = renderizarApp(`/tarifas/temporadas/${FIN_DE_ANO}`, {
      ...conTarifas(),
      [`PATCH ${TEMPORADA}`]: () => exito({ ...finDeAno, estanciaMinima: 3 }),
    });
    expect(await minima()).toHaveValue('');
    expect(screen.getByText('Se puede reservar desde una noche.')).toBeInTheDocument();
    await userEvent.selectOptions(await minima(), '3 noches');
    expect(screen.getByText(/^Quien entre en estas noches reserva 3 o más;/)).toBeInTheDocument();
    await guardar();
    expect(await screen.findByText('Guardaste la temporada Fin de año')).toBeInTheDocument();
    expect(de(`PATCH ${TEMPORADA}`)[0]?.cuerpo).toEqual({ estanciaMinima: 3 });
  });

  it('con mínimo puede quedar sin precios, y la lista lo dice; sin los dos, no', async () => {
    const { de } = renderizarApp(`/tarifas/temporadas/${FIN_DE_ANO}`, {
      ...conMinimo({ estanciaMinima: 4 }),
      [`PATCH ${TEMPORADA}`]: () => exito({ ...finDeAno, estanciaMinima: 4, precios: [] }),
    });
    await userEvent.clear(await screen.findByRole('textbox', { name: 'Matrimonial' }));
    await userEvent.selectOptions(await minima(), 'Sin mínimo');
    await guardar();
    const falta = 'Pon al menos un precio o elige una estancia mínima.';
    expect(await screen.findByText(falta)).toBeInTheDocument();
    await userEvent.selectOptions(await minima(), '4 noches');
    expect(screen.queryByText(falta)).not.toBeInTheDocument();
    await guardar();
    await waitFor(() => {
      expect(de(`PATCH ${TEMPORADA}`)[0]?.cuerpo).toEqual({
        precios: [{ tipoId: DOBLE, precio: null }],
      });
    });
  });

  it('la lista dice el mínimo de cada temporada', async () => {
    renderizarApp('/tarifas', conMinimo({ estanciaMinima: 4, precios: [] }));
    const lista = await screen.findByRole('list', { name: 'Temporadas' });
    expect(within(lista).getByText('Estancia mínima: 4 noches')).toBeInTheDocument();
    expect(within(lista).getByText('Precio normal')).toBeInTheDocument();
  });
});

describe('Reservar menos noches que las mínimas (#79)', () => {
  const salida = sumarDias(HOY, 3);
  const otra = { entrada: sumarDias(HOY, 6), salida: sumarDias(HOY, 7) };

  it('dice el mínimo en vez de ofrecer, y un toque completa las noches', async () => {
    const { de } = renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [COTIZAR]: (c, p, consulta) =>
        consulta?.['salida'] === salida
          ? cotiza([tipoDe()])(c, p, consulta)
          : cotiza([tipoDe()], [otra], 3)(c, p, consulta),
    });
    expect(await screen.findByText('Mínimo 3 noches')).toBeInTheDocument();
    expect(
      screen.getByText(`Es la estancia mínima para entrar el ${textoDiaSemana(HOY)}.`),
    ).toBeInTheDocument();
    expect(screen.getByText('Faltan noches: mínimo 3')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Del / })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Crear reserva' }));
    expect(screen.getByText('Cambia a 3 noches o elige otras fechas.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Cambiar a 3 noches: salida el/ }));
    expect(screen.getByRole('group', { name: 'Lo que hay libre' })).toHaveFocus();
    expect(await screen.findByRole('radio', { name: /Doble/ })).toBeChecked();
    expect(screen.getByLabelText('Entrada')).toHaveValue(HOY);
    expect(de(COTIZAR).at(-1)?.consulta).toMatchObject({ entrada: HOY, salida });
  });

  it('si además está lleno, no propone completar noches ni pedir menos', async () => {
    renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [COTIZAR]: cotiza([tipoDe({ libres: 0 })], [], 3),
    });
    expect(await screen.findByText('No queda nada en esas fechas')).toBeInTheDocument();
    expect(screen.getByText('Tampoco hay en los 15 días cercanos.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Cambiar a/ })).not.toBeInTheDocument();
  });

  it('si el mínimo se puso mientras hablaban, dice por qué no quedó y deja retomarla', async () => {
    renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [RESERVAR]: () => error(409, 'reserva.estancia_minima'),
    });
    await userEvent.click(await screen.findByRole('radio', { name: /Doble/ }));
    await userEvent.click(screen.getByRole('button', { name: /sin sus datos/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear reserva' }));
    expect(
      await screen.findByText('No quedó la reserva. Ahora hay una estancia mínima'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retomar' })).toBeInTheDocument();
  });
});
