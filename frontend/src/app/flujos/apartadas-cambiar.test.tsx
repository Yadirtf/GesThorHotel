import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, PERFIL, renderizarApp } from './app-falsa';
import { apartadaDe, conCalendario, conAncho, dia, habitacionDe } from './datos-calendario';
import { conApartadas, G, GRUPO, grupoDe, LIBERAR, loteDe, PLAZO } from './datos-grupos';

const RUTA = `/reservas/grupos/${G}`;
const tocar = async (nombre: string | RegExp) => {
  await userEvent.click(await screen.findByRole('button', { name: nombre }));
};
const conLote = (reservas = 0) => ({ ...grupoDe(reservas), apartadas: [loteDe()] });

describe('Lo que un grupo tiene apartado (#93)', () => {
  it('dice cuántas, cuándo y hasta cuándo, sin hablar de hospedaje si no hay reservas', async () => {
    renderizarApp(RUTA, conApartadas({ [GRUPO]: () => exito(conLote()) }));
    const lista = await screen.findByRole('list', { name: 'Habitaciones apartadas' });
    expect(within(lista).getByText('2 Doble y 1 Familiar')).toBeInTheDocument();
    expect(within(lista).getByText(/^Apartadas hasta el/)).toBeInTheDocument();
    expect(screen.getByText(/^Grupo 12 · 3 habitaciones apartadas, del/)).toBeInTheDocument();
    expect(screen.queryByText(/Hospedaje/)).not.toBeInTheDocument();
  });

  it('cambia la fecha mandando la que se veía', async () => {
    const { de } = renderizarApp(
      RUTA,
      conApartadas({
        [GRUPO]: () => exito(conLote(2)),
        [PLAZO]: () => exito({ ...conLote(2), apartadas: [loteDe({ hasta: dia(9) })] }),
      }),
    );
    expect(await screen.findByText(/2 habitaciones y 3 apartadas/)).toBeInTheDocument();
    await tocar(/^Cambiar hasta cuándo/);
    const dialogo = await screen.findByRole('dialog');
    const campo = within(dialogo).getByLabelText('Apartadas hasta');
    expect(campo).toHaveValue(dia(3));
    await userEvent.clear(campo);
    await userEvent.type(campo, dia(11));
    await tocar('Guardar la fecha');
    expect(
      within(dialogo).getByText('Puede ser hasta el día en que llegan, no después.'),
    ).toBeInTheDocument();
    await userEvent.clear(campo);
    await userEvent.type(campo, dia(9));
    await tocar('Guardar la fecha');
    expect(await screen.findByText(/^Quedan apartadas hasta el/)).toBeInTheDocument();
    expect(de(PLAZO).map((l) => l.cuerpo)).toEqual([{ hasta: dia(9), hastaVista: dia(3) }]);
  });

  it('libera después de confirmar', async () => {
    let suyas = conLote();
    const { de } = renderizarApp(
      RUTA,
      conApartadas({
        [GRUPO]: () => exito(suyas),
        [LIBERAR]: () => {
          suyas = { ...suyas, apartadas: [] };
          return exito(suyas);
        },
      }),
    );
    await tocar(/^Liberar ya/);
    expect(de(LIBERAR)).toHaveLength(0);
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Liberar ya' }),
    );
    expect(await screen.findByText('3 habitaciones de vuelta a la venta')).toBeInTheDocument();
    expect(screen.getByText('Lo que tenía apartado ya volvió a la venta.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Agregar habitaciones' })).toBeInTheDocument();
  });

  it('si ya se liberaron no deja insistir; sin internet sí', async () => {
    let respuesta: ReturnType<typeof error> = fallo({ tipo: 'red' });
    renderizarApp(
      RUTA,
      conApartadas({ [GRUPO]: () => exito(conLote()), [PLAZO]: () => respuesta }),
    );
    await tocar(/^Cambiar hasta cuándo/);
    const campo = await screen.findByLabelText('Apartadas hasta');
    await userEvent.clear(campo);
    await userEvent.type(campo, dia(5));
    await tocar('Guardar la fecha');
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument();
    respuesta = error(409, 'bloqueo.ya_liberado');
    await tocar('Guardar la fecha');
    expect(await screen.findByText('Ya volvieron a la venta')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar la fecha' })).not.toBeInTheDocument();
  });

  it('con PIN se ven, pero no se cambian', async () => {
    renderizarApp(
      RUTA,
      conApartadas({
        'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, dispositivo: 'Recepción', conPin: true }),
        [GRUPO]: () => exito(conLote(1)),
      }),
    );
    await screen.findByRole('list', { name: 'Habitaciones apartadas' });
    expect(screen.queryByRole('button', { name: /^Liberar ya/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Apartar habitaciones' })).not.toBeInTheDocument();
  });

  it('en el calendario dice para quién se guarda y lleva al grupo', async () => {
    const habitaciones = [habitacionDe('201', [], { apartadas: [apartadaDe()] })];
    const { enrutador } = renderizarApp('/calendario?ver=dia', {
      ...conApartadas(),
      ...conCalendario(habitaciones),
    });
    await tocar(/Apartada.*Grupo de Luz Marina Pérez/);
    expect(await screen.findByText(/vuelve sola a la venta/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reservar la 201' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Ver el grupo' }));
    expect(enrutador.state.location.pathname).toBe(RUTA);
  });

  it('en la cuadrícula ocupa sus noches y también se abre', async () => {
    window.matchMedia = conAncho(90) as unknown as typeof window.matchMedia;
    renderizarApp(
      '/calendario',
      conCalendario([habitacionDe('201', [], { apartadas: [apartadaDe()] })]),
    );
    await tocar(/^Apartada para el grupo de Luz Marina Pérez, del/);
    expect(await screen.findByRole('link', { name: 'Ver el grupo' })).toBeInTheDocument();
  });
});
