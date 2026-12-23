import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { abrirApp, delHistorial, HISTORIAL } from './apoyo-buscador';
import { acceso, FICHA, LUZ, luzBloqueada } from './datos-huespedes';

const abrirFicha = (cambio = {}) => abrirApp(cambio, `/huespedes/${LUZ}`);

describe('Sus reservas, en la ficha del huésped (#84)', () => {
  it('muestra las suyas y «Ver reserva» solo en la sede donde se trabaja', async () => {
    const otra = { reservaId: 'r2', numero: 1007, sedeId: 'otra', sede: 'Playa' };
    const cancelada = { cancelacion: { motivo: 'no-show', penalidad: '36000.00' } };
    const { de } = abrirFicha({
      [HISTORIAL]: () =>
        exito({
          reservas: [delHistorial(), delHistorial({ ...otra, ...cancelada })],
          hayMas: true,
        }),
    });
    const lista = await screen.findByRole('list', { name: 'Reservas del huésped' });
    const [primera, segunda] = within(lista).getAllByRole('listitem');
    expect(primera).toHaveTextContent('Reserva 1042 · Doble');
    expect(segunda).toHaveTextContent('No llegó');
    expect(within(lista).getAllByRole('link')).toHaveLength(1);
    expect(screen.getByText('Estas son las 20 más recientes.')).toBeInTheDocument();
    expect(de(HISTORIAL)[0]?.parametros).toEqual({ huespedId: LUZ });
    await userEvent.click(within(lista).getByRole('link', { name: 'Ver la reserva 1042' }));
    expect(await screen.findByRole('list', { name: 'Reserva encontrada' })).toBeInTheDocument();
  });

  it('sin reservas lo explica, y una falla se puede reintentar', async () => {
    let cortado = true;
    abrirFicha({
      [HISTORIAL]: () =>
        cortado ? fallo({ tipo: 'red' }) : exito({ reservas: [], hayMas: false }),
    });
    expect(await screen.findByText('No pudimos cargar sus reservas')).toBeInTheDocument();
    cortado = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText(/Aún no tiene reservas/)).toBeInTheDocument();
  });

  it.each([
    [
      'sin permiso de reservas',
      { 'GET /api/v1/mi-acceso': () => exito(acceso('huespedes.gestionar')) },
    ],
    ['si retiró su autorización', { [FICHA]: () => exito(luzBloqueada) }],
  ])('no se piden %s', async (_caso, cambio) => {
    const { de } = abrirFicha(cambio);
    await screen.findByRole('heading', { name: 'Luz Marina Pérez' });
    expect(screen.queryByRole('heading', { name: 'Sus reservas' })).not.toBeInTheDocument();
    expect(de(HISTORIAL)).toHaveLength(0);
  });
});
