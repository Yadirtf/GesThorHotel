import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { type Manejadores, CON_SESION, error, PERFIL, renderizarApp } from './app-falsa';
import { costo, tocar } from './apoyo-cancelar';
import { CALENDARIO, calendarioDe, conCalendario, habitacionDe } from './datos-calendario';
import { DE_AYER, HOTEL } from './datos-llegadas';
import { CANCELAR, COSTO, reservaDe } from './datos-reservas';

const POR_ID = 'GET /api/v1/reservas/{reservaId}';
const BOTON = 'No llegó, reserva 1006, Ana Gil';
const { reservaId, numero, huesped, entrada, salida } = DE_AYER;
const RESERVA = {
  ...{ reservaId, numero, huesped, entrada, salida },
  cancelable: ['no-show', 'hotel'],
};
const OTRA = {
  ...{ ...DE_AYER, reservaId: '40000000-0000-4000-8000-000000001007' },
  ...{ numero: 1007, huesped: null },
};
const ANOTADA = {
  ...{ ...RESERVA, cancelable: [] },
  cancelacion: { motivo: 'no-show', penalidad: '0.00' },
};
const abrir = (extra: Manejadores = {}) =>
  renderizarApp('/llegadas?ver=ayer', {
    ...conCalendario(HOTEL),
    [POR_ID]: () => exito(reservaDe(RESERVA)),
    [COSTO]: costo('0.00', { opciones: [{ motivo: 'no-show', penalidad: '0.00' }] }),
    [CANCELAR]: () => exito(reservaDe(ANOTADA)),
    ...extra,
  });
afterEach(cleanup);

describe('marcar que no llegó desde las llegadas (#88)', () => {
  it('pregunta con el cobro, queda anotado y la lista se vuelve a leer', async () => {
    let hotel: readonly object[] = HOTEL;
    const { de } = abrir({
      [CALENDARIO]: (...a) => calendarioDe(hotel)(...a),
      [CANCELAR]: () => {
        hotel = HOTEL.slice(0, 4);
        return exito(reservaDe(ANOTADA));
      },
    });
    await tocar(BOTON);
    expect(await screen.findByRole('dialog', { name: '¿Ana Gil no llegó?' })).toBeVisible();
    expect(screen.getByText(/^Habitación 205 · Reserva 1006 · Ana Gil/)).toBeVisible();
    expect(await screen.findByText(/Confirma que no está en la 205/)).toBeVisible();
    await tocar('Marcar que no llegó');
    expect(await screen.findByText('Reserva 1006: no llegó')).toBeVisible();
    expect(de(CANCELAR)[0]?.cuerpo).toEqual({ motivo: 'no-show', penalidadVista: '0.00' });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: BOTON })).toBeNull();
    });
    expect(screen.getByText('De ayer no falta nadie.')).toBeVisible();
  });

  it('si no se supo cómo quedó, se revisa: ya estaba anotado', async () => {
    let anotada = false;
    abrir({
      [POR_ID]: () => exito(reservaDe(anotada ? ANOTADA : RESERVA)),
      [CANCELAR]: () => {
        anotada = true;
        return error(500);
      },
    });
    await tocar(BOTON);
    await tocar('Marcar que no llegó');
    expect(await screen.findByText('No sabemos si quedó marcada')).toBeVisible();
    await tocar('Volver');
    expect(await screen.findByText('No sabemos si la reserva 1006 quedó marcada')).toBeVisible();
    await tocar('Revisar la reserva');
    expect(await screen.findByText('Reserva 1006: no llegó')).toBeVisible();
    expect(screen.queryByText(/No sabemos si/)).toBeNull();
  });

  it('revisar otra no borra la duda de la primera', async () => {
    const otra = { ...RESERVA, reservaId: OTRA.reservaId, numero: OTRA.numero, huesped: null };
    const yaMarcada = { ...otra, cancelable: [], cancelacion: ANOTADA.cancelacion };
    abrir({
      [CALENDARIO]: calendarioDe([...HOTEL, habitacionDe('206', [OTRA])]),
      [POR_ID]: (_c, parametros) =>
        exito(reservaDe(parametros?.['reservaId'] === reservaId ? RESERVA : yaMarcada)),
      [CANCELAR]: () => error(500),
    });
    await tocar(BOTON);
    await tocar('Marcar que no llegó');
    await screen.findByText('No sabemos si quedó marcada');
    await tocar('Volver');
    await tocar(/^No llegó, reserva 1007/);
    expect(await screen.findByText('Reserva 1007: no llegó')).toBeVisible();
    expect(screen.getByText('No sabemos si la reserva 1006 quedó marcada')).toBeVisible();
  });

  it('si otra persona ya la marcó, al volver la lista se lee de nuevo', async () => {
    const { de } = abrir({ [CANCELAR]: () => error(409, 'reserva.ya_cancelada') });
    await tocar(BOTON);
    await tocar('Marcar que no llegó');
    await screen.findByText('La reserva 1006 ya no está activa');
    const antes = de(CALENDARIO).length;
    await tocar('Volver');
    await waitFor(() => {
      expect(de(CALENDARIO).length).toBeGreaterThan(antes);
    });
  });

  it('si la reserva no se puede abrir, lo dice y no pregunta nada', async () => {
    abrir({ [POR_ID]: () => error(500) });
    await tocar(BOTON);
    expect(await screen.findByText('No pudimos abrir la reserva')).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('con PIN no se marca: dice cómo, y pide la contraseña', async () => {
    abrir({
      ...CON_SESION,
      'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }),
    });
    expect(await screen.findByText(/entra con tu contraseña/)).toBeVisible();
    expect(screen.queryByRole('button', { name: BOTON })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Entrar con contraseña' }));
    expect(await screen.findByLabelText('Contraseña')).toBeVisible();
    await tocar('Volver a Llegadas');
    expect(await screen.findByText('205 · Ana Gil')).toBeVisible();
  });
});
