import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { PERFIL, renderizarApp } from './app-falsa';
import { abrirPregunta, cancela, costo, tocar } from './apoyo-cancelar';
import { abrirConAnticipos, DE_GRUPO, SIN_ANTICIPO, sinAnticipoDe } from './datos-anticipos';
import { conCalendario } from './datos-calendario';
import { FOLIO, folioDe, POR_ID, RUTA } from './datos-folios';
import { conGrupos, G } from './datos-grupos';
import { HOTEL, LLEGA } from './datos-llegadas';
import { CANCELAR, conReservas, COSTO, reservaDe } from './datos-reservas';

const conPin = {
  'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, dispositivo: 'Recepción', conPin: true }),
};
const lee = (reservas: readonly object[]) => ({
  [SIN_ANTICIPO]: () => exito({ reservas, hayMas: false }),
});

describe('Dónde se dice que falta el anticipo (#94)', () => {
  it('con PIN, ni se pregunta ni se dice', async () => {
    const { de } = abrirConAnticipos('/reservas?ver=sin-anticipo', conPin);
    expect(await screen.findByRole('list', { name: 'Últimas reservas' })).toBeVisible();
    expect(screen.queryByText('Sin anticipo')).toBeNull();
    expect(de(SIN_ANTICIPO)).toHaveLength(0);
  });

  it('quien no atiende las cuentas sigue viendo los grupos', async () => {
    const { de } = renderizarApp('/reservas?ver=sin-anticipo', conReservas());
    expect(await screen.findByText('Aún no hay reservas')).toBeVisible();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(de(SIN_ANTICIPO)).toHaveLength(0);
  });

  it('recién creada, se registra de una vez', async () => {
    const creadas: object[] = [];
    abrirConAnticipos('/reservas/nueva', {
      [SIN_ANTICIPO]: () => exito({ reservas: creadas, hayMas: false }),
      'POST /api/v1/reservas': (cuerpo, ...resto) => {
        const r = conReservas()['POST /api/v1/reservas']?.(cuerpo, ...resto);
        const { reservaId } = cuerpo as { reservaId: string };
        creadas.push(sinAnticipoDe({ reservaId, huesped: null }));
        return r ?? exito(null);
      },
    });
    await userEvent.click(await screen.findByRole('radio', { name: /Doble/ }));
    await tocar('Seguir sin sus datos');
    await tocar('Crear reserva');
    const aviso = (await screen.findByText('Quedó la reserva 1042')).closest('[role]');
    expect(aviso).not.toBeNull();
    expect(
      await within(aviso as HTMLElement).findByRole('link', {
        name: 'Registrar anticipo de la reserva 1042',
      }),
    ).toBeVisible();
  });

  it('al cancelarla se vuelve a leer a quién le falta', async () => {
    let falta = true;
    abrirConAnticipos('/reservas', {
      [SIN_ANTICIPO]: () => exito({ reservas: falta ? [sinAnticipoDe()] : [], hayMas: false }),
      [COSTO]: costo('0.00'),
      [CANCELAR]: (cuerpo) => {
        falta = false;
        return cancela(cuerpo);
      },
    });
    expect(await screen.findByRole('radio', { name: 'Sin anticipo 1' })).toBeVisible();
    await abrirPregunta();
    await screen.findByText('No se cobra nada');
    await tocar('Cancelar la reserva');
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Sin anticipo 0' })).toBeVisible();
    });
  });

  it('en su grupo se dice una vez, y se registra en cualquiera', async () => {
    renderizarApp(`/reservas/grupos/${G}`, {
      ...conGrupos(lee(DE_GRUPO)),
      'GET /api/v1/mi-acceso': conReservas('folios.gestionar')['GET /api/v1/mi-acceso'] as never,
    });
    expect(await screen.findByText(/cubre a todo el grupo/)).toBeVisible();
    expect(screen.getAllByText('Sin anticipo')).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: /^Registrar anticipo/ })).toHaveLength(2);
  });

  it('en llegadas se marca junto al estado de la habitación', async () => {
    const llega = { ...LLEGA, grupo: null, total: '180000.00' };
    renderizarApp('/llegadas', {
      ...conCalendario(HOTEL, 'folios.gestionar'),
      ...lee([{ ...sinAnticipoDe(), ...llega }]),
    });
    const marca = await screen.findByText('Sin anticipo');
    const ficha = within(marca.closest('li') ?? document.body);
    expect(ficha.getByText('201 · Luz Marina Pérez')).toBeVisible();
    expect(ficha.getByRole('link', { name: /^Registrar pago/ })).toBeVisible();
  });

  it('si al llegar a la cuenta ya no debe nada, no se abre el diálogo', async () => {
    renderizarApp(
      RUTA,
      {
        ...conReservas('folios.gestionar'),
        [POR_ID]: () => exito(reservaDe()),
        [FOLIO]: () =>
          exito({ ...folioDe(), saldo: '0.00', cuentas: [{ numero: 1, saldo: '0.00' }] }),
      },
      { aPagar: true },
    );
    expect(await screen.findByText('Aún no hay pagos.')).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
