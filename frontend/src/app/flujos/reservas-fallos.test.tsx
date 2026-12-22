import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import {
  conReservas,
  cotiza,
  COTIZAR,
  familiar,
  reserva,
  RESERVAR,
  tipoDe,
  ULTIMAS,
} from './datos-reservas';

const SALIR = 'POST /api/v1/sesion/cerrar';
const sinSenal = () => fallo({ tipo: 'red' as const });
const boton = (name: string) => screen.getByRole('button', { name });

/** Pide una Doble sin datos del huésped. */
async function pedir(manejadores: Manejadores) {
  const app = renderizarApp('/reservas/nueva', { ...conReservas(), ...manejadores });
  await userEvent.click(await screen.findByRole('radio', { name: /Doble/ }));
  await userEvent.click(boton('Reservar sin sus datos'));
  await userEvent.click(boton('Crear reserva'));
  return app;
}

describe('Una reserva que no se confirma (#80)', () => {
  it('sin internet no la da por hecha, insiste con el mismo id y avisa en las demás pantallas', async () => {
    let hayInternet = false;
    const { de, enrutador } = await pedir({
      [RESERVAR]: (cuerpo) => (hayInternet ? reserva()(cuerpo) : sinSenal()),
    });
    expect(await screen.findByText('Todavía no está confirmada')).toBeInTheDocument();
    expect(screen.queryByText(/Quedó la reserva/)).not.toBeInTheDocument();
    await enrutador.navigate({ to: '/politicas' });
    expect(await screen.findByText('Una reserva sigue sin confirmar')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Ver reservas' }));
    hayInternet = true;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(await screen.findByText('Quedó la reserva 1042')).toBeInTheDocument();
    const ids = de(RESERVAR).map(({ cuerpo }) => (cuerpo as { reservaId: string }).reservaId);
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(1);
  });

  it('salir de la app con una sin confirmar pregunta primero, y al salir no queda nada', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { de } = await pedir({ [RESERVAR]: sinSenal, [SALIR]: () => exito(undefined) });
    await screen.findByText('Todavía no está confirmada');
    await userEvent.click(boton('Salir'));
    expect(confirmar).toHaveBeenCalledWith(
      expect.stringContaining('Hay una reserva sin confirmar'),
    );
    expect(de(SALIR)).toHaveLength(0);
    confirmar.mockReturnValue(true);
    await userEvent.click(boton('Salir'));
    expect(await screen.findByRole('heading', { name: 'Entra a tu hotel' })).toBeInTheDocument();
    const pedidas = de(RESERVAR).length;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(de(RESERVAR)).toHaveLength(pedidas);
    confirmar.mockRestore();
  });

  it('si el precio cambió se retoma con todo puesto, dice cuál era y cuál es, y sirve el mismo id', async () => {
    let subio = false;
    const { de } = await pedir({
      [COTIZAR]: (...datos) =>
        cotiza([subio ? tipoDe({ total: '200000.00' }) : tipoDe(), familiar()])(...datos),
      [RESERVAR]: (cuerpo) => {
        if (subio) return reserva({ total: '200000.00' })(cuerpo);
        subio = true;
        return error(409, 'reserva.precio_cambio');
      },
    });
    expect(await screen.findByText('No quedó la reserva. El precio cambió')).toBeInTheDocument();
    await userEvent.click(boton('Retomar'));
    expect(await screen.findByText(/Antes \$\s180\.000, ahora \$\s200\.000/)).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: /Doble/ })).toBeChecked();
    await userEvent.click(boton('Crear reserva'));
    expect(await screen.findByText('Quedó la reserva 1042')).toBeInTheDocument();
    const pedidos = de(RESERVAR).map(({ cuerpo }) => cuerpo as Record<string, string>);
    expect(pedidos.map((p) => p['totalVisto'])).toEqual(['180000.00', '200000.00']);
    expect(pedidos[0]?.['reservaId']).toBe(pedidos[1]?.['reservaId']);
  });

  it('si se llenó lo dice; descartarla pregunta antes y la quita', async () => {
    const { enrutador } = await pedir({
      [RESERVAR]: () => error(409, 'disponibilidad.agotada'),
    });
    expect(
      await screen.findByText('No quedó la reserva. Se acaba de llenar: Doble'),
    ).toBeInTheDocument();
    await enrutador.navigate({ to: '/politicas' });
    expect(await screen.findByText('Una reserva no quedó')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Ver reservas' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Descartar esta reserva?' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Descartar' }));
    expect(screen.queryByText(/No quedó la reserva/)).not.toBeInTheDocument();
  });

  it('sin respuesta y luego un rechazo que no miró si existía: no dice que no quedó', async () => {
    let primera = true;
    await pedir({
      [RESERVAR]: () => {
        if (!primera) return error(403, 'permiso.insuficiente');
        primera = false;
        return sinSenal();
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar ahora' }));
    expect(await screen.findByText('No sabemos si quedó')).toBeInTheDocument();
    expect(screen.queryByText(/No quedó/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retomar' })).not.toBeInTheDocument();
  });

  it('retomar una no borra la otra que se está llenando sin preguntar', async () => {
    const { enrutador } = await pedir({ [RESERVAR]: () => error(409, 'disponibilidad.agotada') });
    await screen.findByRole('button', { name: 'Retomar' });
    await enrutador.navigate({ to: '/reservas/nueva' });
    await userEvent.click(await screen.findByRole('radio', { name: /Familiar/ }));
    await enrutador.navigate({ to: '/reservas' });
    await userEvent.click(await screen.findByRole('button', { name: 'Retomar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Tienes otra reserva a medias' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Retomar esta' }));
    expect(await screen.findByRole('radio', { name: /Doble/ })).toBeChecked();
  });

  it('si ya había quedado con otros datos no deja retomarla', async () => {
    await pedir({ [RESERVAR]: () => error(409, 'reserva.id_en_uso') });
    expect(await screen.findByText('Ya había quedado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retomar' })).not.toBeInTheDocument();
    await userEvent.click(boton('Entendido'));
    expect(screen.queryByText('Ya había quedado')).not.toBeInTheDocument();
  });

  it('la que quedó se cuenta una vez y aparece en la lista', async () => {
    const guardadas: unknown[] = [];
    const { enrutador } = await pedir({
      [RESERVAR]: (cuerpo) => {
        const r = reserva()(cuerpo);
        guardadas.push(r.valor);
        return r;
      },
      [ULTIMAS]: () => exito({ reservas: guardadas, siguiente: null }),
    });
    expect(await screen.findByText('Quedó la reserva 1042')).toBeInTheDocument();
    const lista = await screen.findByRole('list', { name: 'Últimas reservas' });
    expect(within(lista).getByText(/Reserva 1042 · Doble · 2 personas/)).toBeInTheDocument();
    await enrutador.navigate({ to: '/politicas' });
    await screen.findByRole('heading', { name: 'Políticas de la sede' });
    await enrutador.navigate({ to: '/reservas' });
    await screen.findByRole('list', { name: 'Últimas reservas' });
    expect(screen.queryByText('Quedó la reserva 1042')).not.toBeInTheDocument();
  });
});
