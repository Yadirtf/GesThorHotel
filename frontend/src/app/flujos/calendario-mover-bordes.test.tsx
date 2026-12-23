import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import {
  abrir,
  CAMBIAR,
  COTIZAR_CAMBIO,
  cotizado,
  elegir,
  guardar,
  HOTEL,
  salirEl,
  tocar,
} from './apoyo-mover';
import { CALENDARIO, calendarioDe, conAncho, conCalendario, dia, H202 } from './datos-calendario';
import { reservaDe, ULTIMAS } from './datos-reservas';

/** Lo que pasa cuando algo no sale a la primera al mover una reserva (#85). */
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const entrarEl = (valor: string) => {
  fireEvent.change(screen.getByLabelText('Entrada'), { target: { value: valor } });
};

it('borrar el mes y volver a escribirlo no alarga la estadía', async () => {
  await abrir();
  for (const valor of ['', '2026-01-05', dia(5)]) entrarEl(valor);
  expect(screen.getByLabelText('Salida')).toHaveValue(dia(7));
  expect(screen.queryByText(/ya pasó/)).toBeNull();
});

it('cerrar sin saber si quedó deja un aviso', async () => {
  await abrir({ [CAMBIAR]: () => error(503) });
  await elegir(H202);
  await tocar(await guardar());
  await userEvent.click(await screen.findByRole('button', { name: 'Volver' }));
  expect(
    await screen.findByText('No sabemos si quedó el cambio de Luz Marina Pérez'),
  ).toBeVisible();
});

it('tras uno sin respuesta no asegura que fue otra persona', async () => {
  let vez = 0;
  await abrir({
    [CAMBIAR]: () => ((vez += 1) === 1 ? error(503) : error(409, 'reserva.cambio_entretanto')),
  });
  await elegir(H202);
  await tocar(await guardar());
  await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByText('La reserva ya no está como la viste')).toBeVisible();
  expect(screen.queryByText(/Alguien cambió/)).toBeNull();
});

it('deshacer sin respuesta no se da por hecho y se puede reintentar', async () => {
  let vez = 0;
  await abrir({ [CAMBIAR]: () => ((vez += 1) === 2 ? error(503) : exito(reservaDe())) });
  await elegir(H202);
  await tocar(await guardar());
  await userEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));
  expect(await screen.findByText('No sabemos si se deshizo')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByText('Listo: Luz Marina Pérez vuelve a la 201')).toBeVisible();
});

it('a días que no se ven, ofrece solo las que están libres allá y luego lleva a verlos', async () => {
  const { de } = await abrir({
    [COTIZAR_CAMBIO]: () => exito(cotizado({ cancelarCuesta: true })),
  });
  entrarEl(dia(60));
  await waitFor(() => {
    expect(de(CALENDARIO).at(-1)?.consulta).toMatchObject({ desde: dia(60), noches: 2 });
  });
  expect(await screen.findByText(/Con estas fechas, cancelar ya cuesta/)).toBeVisible();
  await tocar(await guardar());
  await userEvent.click(await screen.findByRole('button', { name: 'Ver esos días' }));
  await waitFor(() => {
    expect(de(CALENDARIO).at(-1)?.consulta).toMatchObject({ desde: dia(60) });
  });
});

it('si esos días no se pudieron leer, lo dice en vez de ofrecerlas como libres', async () => {
  const leer = calendarioDe(HOTEL);
  await abrir({
    [CALENDARIO]: (_c, _p, consulta) =>
      consulta?.['desde'] === dia(60) ? error(503) : leer(_c, _p, consulta),
  });
  entrarEl(dia(60));
  expect(await screen.findByText(/Aún no sabemos cuáles están libres/)).toBeVisible();
});

it('desde Reservas se abre su pregunta sin buscarla otra vez, una sola vez', async () => {
  vi.stubGlobal('matchMedia', conAncho(90));
  renderizarApp('/reservas', {
    ...conCalendario(HOTEL),
    [ULTIMAS]: () =>
      exito({ reservas: [reservaDe({ entrada: dia(1), salida: dia(3) })], siguiente: null }),
  });
  await userEvent.click(
    await screen.findByRole('link', { name: 'Cambiar habitación o fechas, reserva 1042' }),
  );
  const dialogo = await screen.findByRole('dialog', { name: 'Cambiar la reserva 1042' });
  await userEvent.click(within(dialogo).getByRole('button', { name: 'Volver' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('al alargar sigue a la vista y no ofrece llevar a otro día', async () => {
  await abrir({ [COTIZAR_CAMBIO]: () => exito(cotizado({ total: '540000.00', agregadas: 1 })) });
  salirEl(4);
  await tocar(await guardar());
  expect(await screen.findByText(/^Luz Marina Pérez queda del /)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Ver esos días' })).toBeNull();
});
