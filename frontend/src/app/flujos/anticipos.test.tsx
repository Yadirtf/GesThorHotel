import axe from 'axe-core';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { tocar } from './apoyo-cancelar';
import {
  abrirConAnticipos,
  DE_GRUPO,
  FUTURA,
  SIN_ANTICIPO,
  sinAnticipoDe,
} from './datos-anticipos';
import { PAGO, POR_ID } from './datos-folios';
import { GRUPO, grupoDe } from './datos-grupos';
import { HOY, MANANA, reservaDe } from './datos-reservas';

const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const registrar = () =>
  screen.findByRole('link', {
    name: 'Registrar anticipo de la reserva 1042, Luz Marina Pérez',
  });
/** Al volver a la pestaña con la lectura ya vieja. */
const releer = async () => {
  const ahora = Date.now();
  const reloj = vi.spyOn(Date, 'now').mockReturnValue(ahora + 600_000);
  await act(async () => {
    window.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
  });
  reloj.mockRestore();
};
const enPrincipal = () => within(screen.getByRole('main'));

describe('Pedir el anticipo (#94)', () => {
  it('se ve a quién le falta, se registra en su cuenta y sale de la lista', async () => {
    const { de, enrutador } = abrirConAnticipos('/reservas');
    await userEvent.click(await screen.findByRole('radio', { name: 'Sin anticipo 1' }));
    expect(enrutador.state.location.search).toEqual({ ver: 'sin-anticipo' });
    expect(await screen.findByRole('list', { name: 'Reservas sin anticipo' })).toHaveTextContent(
      /Luz Marina Pérez.*Reserva 1042.*\$\s180\.000/,
    );
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
    await userEvent.click(await registrar());
    const dialogo = within(await screen.findByRole('dialog', { name: 'Registrar anticipo' }));
    expect(dialogo.getByLabelText(/De cuánto es el anticipo/)).toHaveValue('');
    expect(dialogo.getByText(/^Falta por pagar \$\s180\.000\.$/)).toBeVisible();
    expect(dialogo.getByText(/no te fíes solo del comprobante/)).toBeVisible();
    await userEvent.click(dialogo.getByRole('button', { name: 'Registrar anticipo' }));
    expect(dialogo.getByText('Escribe de cuánto es')).toBeVisible();
    expect(dialogo.getByText('Elige cómo lo pagó')).toBeVisible();
    await userEvent.type(dialogo.getByLabelText(/De cuánto es el anticipo/), '50000');
    await userEvent.click(dialogo.getByRole('radio', { name: 'Nequi' }));
    await tocar(/^Registrar \$\s50\.000$/);
    expect(await screen.findByText(/^Registramos el anticipo de \$\s50\.000$/)).toBeVisible();
    expect(de(PAGO)[0]?.cuerpo).toMatchObject({ monto: '50000.00', medio: 'nequi' });
    // Recargar o volver atrás no abre el diálogo otra vez.
    expect(enrutador.state.location.state.aPagar).toBeUndefined();
    await userEvent.click(enPrincipal().getByRole('link', { name: 'Reservas' }));
    expect(enrutador.state.location.href).toBe('/reservas?ver=sin-anticipo');
    expect(await screen.findByText('Nadie te debe el anticipo')).toBeVisible();
  });

  it('en las últimas se marca solo la que falta', async () => {
    abrirConAnticipos('/reservas');
    expect(await registrar()).toBeVisible();
    expect(screen.getAllByText('Sin anticipo', { selector: 'span' })).toHaveLength(1);
    expect(
      screen.getByRole('link', { name: 'Ver la cuenta de la reserva 1050, Luz Marina Pérez' }),
    ).toBeVisible();
  });

  it('la que llega hoy ya no es un anticipo: el pago viene lleno', async () => {
    abrirConAnticipos('/reservas', {}, { entrada: HOY, salida: MANANA });
    await userEvent.click(
      await screen.findByRole('link', { name: /^Registrar pago de la reserva 1042/ }),
    );
    const dialogo = within(await screen.findByRole('dialog', { name: 'Registrar pago' }));
    expect(dialogo.getByLabelText(/Cuánto paga/)).toHaveValue('180.000');
  });

  it('un grupo es una sola fila, y si hay más de las que caben no se cuenta', async () => {
    abrirConAnticipos('/reservas?ver=sin-anticipo', {
      [SIN_ANTICIPO]: () => exito({ reservas: [...DE_GRUPO, sinAnticipoDe()], hayMas: true }),
    });
    const lista = await screen.findByRole('list', { name: 'Reservas sin anticipo' });
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2);
    expect(within(lista).getByText('Grupo 12 · 2 habitaciones por llegar')).toBeVisible();
    expect(
      within(lista).getByRole('link', { name: 'Ver el grupo: Grupo de Transportes Andinos' }),
    ).toBeVisible();
    expect(lista).toHaveTextContent(/\$\s360\.000/);
    expect(screen.getByText(/Ves las que llegan primero/)).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Sin anticipo' })).toBeChecked();
  });

  it('si no se pudo leer, se reintenta; en las demás listas no se afirma nada', async () => {
    let falla = true;
    abrirConAnticipos('/reservas?ver=sin-anticipo', {
      [SIN_ANTICIPO]: () =>
        falla ? fallo({ tipo: 'red' }) : exito({ reservas: [sinAnticipoDe()], hayMas: false }),
    });
    expect(await screen.findByText('No pudimos cargar las reservas sin anticipo')).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'Últimas' }));
    expect(await screen.findByRole('link', { name: /^Ver la cuenta.*1042/ })).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'Sin anticipo' }));
    falla = false;
    await tocar('Reintentar');
    expect(await registrar()).toBeVisible();
  });

  it('un corte de red no borra las marcas: parecería que ya pagaron', async () => {
    let falla = false;
    abrirConAnticipos('/reservas?ver=sin-anticipo', {
      [SIN_ANTICIPO]: () =>
        falla ? fallo({ tipo: 'red' }) : exito({ reservas: [sinAnticipoDe()], hayMas: false }),
    });
    expect(await registrar()).toBeVisible();
    falla = true;
    await releer();
    expect(await screen.findByText('No pudimos actualizar esta lista')).toBeVisible();
    expect(await registrar()).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Sin anticipo 1' })).toBeVisible();
  });

  it('desde un grupo y su cuenta se vuelve a la misma lista', async () => {
    const { enrutador } = abrirConAnticipos('/reservas?ver=sin-anticipo', {
      [SIN_ANTICIPO]: () => exito({ reservas: DE_GRUPO, hayMas: false }),
      [GRUPO]: () => exito(grupoDe()),
    });
    await userEvent.click(await screen.findByRole('link', { name: /^Ver el grupo/ }));
    await userEvent.click(
      (await screen.findAllByRole('link', { name: /^Registrar/ }))[0] as Element,
    );
    await tocar('Volver');
    await userEvent.click(await enPrincipal().findByRole('link', { name: 'El grupo' }));
    await userEvent.click(await enPrincipal().findByRole('link', { name: 'Sin anticipo' }));
    expect(enrutador.state.location.href).toBe('/reservas?ver=sin-anticipo');
  });

  it('si después de cobrar falla la lectura de la reserva, no se vuelve a pedir el pago', async () => {
    let falla = false;
    const { de } = abrirConAnticipos('/reservas?ver=sin-anticipo', {
      [POR_ID]: () => (falla ? fallo({ tipo: 'red' }) : exito(reservaDe(FUTURA))),
    });
    await userEvent.click(await registrar());
    const dialogo = within(await screen.findByRole('dialog'));
    falla = true;
    await userEvent.type(dialogo.getByLabelText(/De cuánto/), '50000');
    await userEvent.click(dialogo.getByRole('radio', { name: 'Nequi' }));
    await tocar(/^Registrar \$/);
    expect(await screen.findByText(/^Registramos el anticipo/)).toBeVisible();
    await waitFor(() => {
      expect(de(POR_ID).length).toBeGreaterThan(1);
    });
    expect(screen.getByText(/^Registramos el anticipo/)).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Registrar otro anticipo' })).toBeVisible();
  });
});
