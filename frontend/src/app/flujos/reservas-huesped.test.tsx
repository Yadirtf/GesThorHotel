import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import {
  ABIERTA,
  AUTORIZACION,
  BUSCAR,
  encontrada,
  luz,
  REGISTRAR,
  SIN_CONTACTO,
} from './datos-huespedes';
import { conReservas, RESERVAR } from './datos-reservas';

const nadie = () => exito({ huespedes: [], hayMas: false });
const buscar = async (numero: string) => {
  const campo = await screen.findByLabelText('Documento o celular');
  await userEvent.clear(campo);
  await userEvent.type(campo, `${numero}{Enter}`);
};
const registrar = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Registrar huésped' }));
};
const boton = (name: string) => screen.getByRole('button', { name });

describe('Huésped nuevo sin salir de la reserva (#80)', () => {
  it('por celular: pide solo el nombre y el permiso, y queda elegido', async () => {
    const { de } = renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [BUSCAR]: nadie,
      [REGISTRAR]: () => exito(luz),
    });
    await buscar('300 123 4567');
    await registrar();
    expect(await screen.findByLabelText('Celular')).toHaveValue('300 123 4567');
    expect(screen.queryByLabelText('Número de documento')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Nombres'), 'Luz Marina');
    await userEvent.click(screen.getByRole('radio', { name: 'Por teléfono' }));
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(boton('Guardar huésped'));
    expect(await screen.findByText('Luz Marina Pérez')).toBeInTheDocument();
    expect(de(REGISTRAR)[0]?.cuerpo).toMatchObject({
      telefono: '300 123 4567',
      documento: null,
      autorizacion: { canal: 'telefono' },
    });
  });

  it('con la ficha a medias pide guardarla, y salir pregunta antes', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { de, enrutador } = renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [BUSCAR]: nadie,
    });
    await buscar('1098764321');
    await registrar();
    await userEvent.type(await screen.findByLabelText('Nombres'), 'Luz');
    await userEvent.click(boton('Crear reserva'));
    expect(
      (await screen.findAllByText('Guarda al huésped antes de crear la reserva.')).length,
    ).toBeGreaterThan(0);
    expect(de(RESERVAR)).toHaveLength(0);
    // Una navegación que se queda aquí no termina: no se espera por ella.
    void enrutador.navigate({ to: '/reservas' });
    await waitFor(() => {
      expect(confirmar).toHaveBeenCalledOnce();
    });
    expect(enrutador.state.location.pathname).toBe('/reservas/nueva');
    await userEvent.click(screen.getByRole('button', { name: /No autoriza/ }));
    expect(screen.getByText('Sin datos del huésped')).toBeInTheDocument();
    await enrutador.navigate({ to: '/reservas' });
    expect(confirmar).toHaveBeenCalledOnce();
    confirmar.mockRestore();
  });

  it('un celular de varias personas deja elegir cuál', async () => {
    renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [BUSCAR]: () =>
        exito({
          huespedes: [encontrada, { ...encontrada, huespedId: 'otro', nombres: 'Pedro' }],
          hayMas: false,
        }),
    });
    await buscar('3001234567');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Es esta persona: Pedro Pérez' }),
    );
    expect(screen.getByRole('list', { name: 'Huésped de la reserva' })).toHaveTextContent(
      'Pedro Pérez',
    );
    await userEvent.click(boton('Cambiar'));
    expect(screen.getByLabelText('Documento o celular')).toHaveValue('');
  });

  it.each([
    [
      'el registro aún no abre',
      { ...ABIERTA, abierta: false },
      'El registro de huéspedes abre pronto',
    ],
    ['falta el contacto', SIN_CONTACTO, 'Falta el contacto para datos personales'],
  ])('si %s lo explica y deja reservar sin sus datos', async (_caso, autorizacion, titulo) => {
    renderizarApp('/reservas/nueva', {
      ...conReservas(),
      [BUSCAR]: nadie,
      [AUTORIZACION]: () => exito(autorizacion),
    });
    await buscar('1098764321');
    await registrar();
    expect(await screen.findByText(titulo)).toBeInTheDocument();
    await userEvent.click(boton('Reservar sin sus datos'));
    expect(screen.getByText('Sin datos del huésped')).toBeInTheDocument();
  });
});
