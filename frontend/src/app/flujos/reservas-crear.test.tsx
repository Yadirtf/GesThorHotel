import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { sumarDias } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { BUSCAR, LUZ } from './datos-huespedes';
import {
  conReservas,
  cotiza,
  COTIZAR,
  DOBLE,
  FAMILIAR,
  familiar,
  HOY,
  MANANA,
  RESERVAR,
  tipoDe,
} from './datos-reservas';

const crear = () => screen.getByRole('button', { name: 'Crear reserva' });
const elegir = async (nombre: RegExp) => {
  await userEvent.click(await screen.findByRole('radio', { name: nombre }));
};
const sinDatos = () =>
  userEvent.click(screen.getByRole('button', { name: 'Reservar sin sus datos' }));

describe('Crear una reserva (#80)', () => {
  it('muestra lo disponible del más barato al más caro y reserva con el total que se dijo', async () => {
    const { de, enrutador } = renderizarApp('/reservas/nueva', conReservas());
    const opciones = await screen.findAllByRole('radio');
    expect(opciones.map((o) => (o as HTMLInputElement).value)).toEqual([DOBLE, FAMILIAR]);
    expect(screen.getByText('Elige una habitación')).toBeInTheDocument();
    await elegir(/Doble/);
    await userEvent.type(screen.getByLabelText('Documento o celular'), '1098764321{Enter}');
    expect(await screen.findByText('Luz Marina Pérez')).toBeInTheDocument();
    expect(screen.getByText('Puedes cancelar sin costo.')).toBeInTheDocument();
    await userEvent.click(crear());
    expect(await screen.findByText('Quedó la reserva 1042')).toBeInTheDocument();
    expect(de(RESERVAR)).toHaveLength(1);
    expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({
      tipoId: DOBLE,
      entrada: HOY,
      salida: MANANA,
      personas: 2,
      huespedId: LUZ,
      totalVisto: '180000.00',
    });
    expect(enrutador.state.location.pathname).toBe('/reservas');
    expect(JSON.stringify(enrutador.state.location)).not.toContain('Luz');
  });

  it('sin elegir habitación ni huésped dice qué falta y no manda nada', async () => {
    const { de } = renderizarApp('/reservas/nueva', conReservas());
    await screen.findAllByRole('radio');
    await userEvent.click(crear());
    expect(await screen.findByText('Hay 2 datos por corregir')).toBeInTheDocument();
    expect(screen.getAllByText('Elige la habitación.')).toHaveLength(2);
    await userEvent.click(
      screen.getByRole('button', { name: 'Busca al huésped o elige reservar sin sus datos.' }),
    );
    expect(screen.getByRole('group', { name: '¿A nombre de quién?' })).toHaveFocus();
    expect(de(RESERVAR)).toHaveLength(0);
  });

  it('si solo hay una habitación disponible ya viene elegida', async () => {
    renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [COTIZAR]: cotiza([tipoDe(), familiar({ libres: 0 })]),
    });
    expect(await screen.findByRole('radio', { name: /Doble/ })).toBeChecked();
    expect(screen.getByRole('list', { name: 'No disponibles' })).toHaveTextContent(
      'Familiar: Llena en esas fechas',
    );
  });

  it('mover la entrada conserva las noches, y no queda a la vista el precio anterior', async () => {
    const { de } = renderizarApp('/reservas/nueva', conReservas());
    await elegir(/Doble/);
    const [entrada, salida] = [sumarDias(HOY, 10), sumarDias(HOY, 13)];
    fireEvent.change(screen.getByLabelText('Salida'), { target: { value: sumarDias(HOY, 3) } });
    fireEvent.change(screen.getByLabelText('Entrada'), { target: { value: entrada } });
    expect(screen.getByLabelText('Salida')).toHaveValue(salida);
    expect(screen.queryByText('$ 180.000')).not.toBeInTheDocument();
    expect(screen.getByText('Calculando el precio…')).toBeInTheDocument();
    await waitFor(() => {
      expect(de(COTIZAR).at(-1)?.consulta).toEqual({ entrada, salida, personas: 2 });
    });
    // Una sola pregunta por las fechas nuevas: no una por cada campo.
    expect(de(COTIZAR)).toHaveLength(2);
    expect(await screen.findByRole('radio', { name: /Doble/ })).toBeChecked();
  });

  it('si la elegida deja de servir, lo dice y pide otra', async () => {
    renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [COTIZAR]: (c, p, consulta) =>
        cotiza([
          Number(consulta?.['personas']) > 2
            ? tipoDe({ problema: 'no-caben', total: null })
            : tipoDe(),
          familiar(),
          familiar({ tipoId: '30000000-0000-4000-8000-000000000003', nombre: 'Suite' }),
        ])(c, p, consulta),
    });
    await elegir(/Doble/);
    await userEvent.click(screen.getByRole('button', { name: 'Agregar: Personas' }));
    expect(await screen.findByText('Ya no puedes ofrecer: Doble')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Caben hasta 2 personas. Elige otra.');
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked();
  });

  it('una fecha imposible se explica al salir del campo y no pregunta por ella', async () => {
    const { de } = renderizarApp('/reservas/nueva', conReservas());
    await screen.findAllByRole('radio');
    const salida = screen.getByLabelText('Salida');
    fireEvent.change(salida, { target: { value: HOY } });
    expect(screen.queryByText('La salida va después de la entrada.')).not.toBeInTheDocument();
    fireEvent.blur(salida);
    expect(screen.getByText('La salida va después de la entrada.')).toBeInTheDocument();
    expect(screen.getByText('Elige las fechas para ver qué hay libre.')).toBeInTheDocument();
    expect(de(COTIZAR)).toHaveLength(1);
  });

  it('al ir a otra pantalla y volver sigue donde iba, y se puede empezar de nuevo', async () => {
    const { enrutador } = renderizarApp('/reservas/nueva', conReservas());
    await elegir(/Familiar/);
    await sinDatos();
    await enrutador.navigate({ to: '/reservas' });
    await screen.findByText('Aún no hay reservas');
    await enrutador.navigate({ to: '/reservas/nueva' });
    expect(await screen.findByText('Seguimos donde ibas')).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: /Familiar/ })).toBeChecked();
    expect(screen.getByText('Sin datos del huésped')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Empezar de nuevo' }));
    expect(screen.queryByText('Seguimos donde ibas')).not.toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: /Familiar/ })).not.toBeChecked();
    expect(screen.getByLabelText('Documento o celular')).toBeInTheDocument();
  });

  it('sin permiso para reservar dice a quién pedirlo y no pregunta nada', async () => {
    const { de } = renderizarApp('/reservas/nueva', {
      ...conReservas(),
      'GET /api/v1/mi-acceso': () => error(403),
    });
    await waitFor(() => {
      expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    });
    expect(de(COTIZAR)).toHaveLength(0);
  });
});

describe('A nombre de quién', () => {
  it('no se puede elegir a quien retiró su autorización, pero sí reservar sin sus datos', async () => {
    const { de } = renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [BUSCAR]: () => ({
        ok: true as const,
        valor: {
          huespedes: [
            {
              huespedId: LUZ,
              nombres: 'Luz Marina',
              apellidos: 'Pérez',
              telefonoTerminaEn: null,
              documento: { tipo: 'cc', terminaEn: '4321' },
              estado: 'revocada',
            },
          ],
          hayMas: false,
        },
      }),
    });
    await elegir(/Doble/);
    await userEvent.type(screen.getByLabelText('Documento o celular'), '1098764321{Enter}');
    const lista = await screen.findByRole('list', { name: 'Huéspedes encontrados' });
    expect(within(lista).getByText('Retiró su autorización')).toBeInTheDocument();
    expect(within(lista).queryByRole('button')).not.toBeInTheDocument();
    await sinDatos();
    await userEvent.click(crear());
    expect(await screen.findByText('Dale este número: 1042. Con él la encontrarán.')).toBeVisible();
    expect(de(RESERVAR)[0]?.cuerpo).toMatchObject({ huespedId: null });
  });
});
